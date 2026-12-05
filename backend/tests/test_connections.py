import asyncio
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import Settings
from app.core.database import Database
from app.main import create_app
from app.modules.system.connections import ConnectionChecks
from app.modules.system.service import system_status


def configure_services(settings: Settings) -> None:
    settings.supabase_url = "https://example.supabase.co"
    settings.supabase_secret_key = SecretStr("test-storage-secret")
    settings.twelve_data_enabled = True
    settings.twelve_data_api_key = SecretStr("test-twelve-secret")
    settings.sec_edgar_enabled = True
    settings.sec_edgar_user_agent = "Test app contact@example.test"
    settings.fred_enabled = True
    settings.fred_api_key = SecretStr("test-fred-secret")


def test_read_only_checks_cached_and_secrets_not_returned(settings: Settings) -> None:
    configure_services(settings)
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        assert request.method == "GET"
        if request.url.host == "example.supabase.co":
            payload = {"id": "zyinv-storage", "public": False}
        elif request.url.host == "api.twelvedata.com":
            assert request.headers["Authorization"] == "apikey test-twelve-secret"
            assert "test-twelve-secret" not in str(request.url)
            payload = {"current_usage": 0, "plan_limit": 8}
        elif request.url.host == "data.sec.gov":
            payload = {"cik": "0000320193"}
        else:
            payload = {"seriess": [{"id": "GDP"}]}
        return httpx.Response(200, json=payload)

    async def run():
        checker = ConnectionChecks(settings, Database(settings))
        assert all(c.state != "connected" for c in checker.status().components)
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            result = await checker.check(client)
            cached = await checker.check(client)
        assert len(requests) == 4
        assert result == cached or result.components == cached.components
        assert len([c for c in result.components if c.state == "connected"]) == 4
        assert "secret" not in result.model_dump_json()
        return checker

    asyncio.run(run())


@pytest.mark.parametrize(
    ("status_code", "payload", "expected"),
    [
        (401, {"message": "contains test-secret"}, "HTTP 401"),
        (429, {}, "rate limit"),
        (200, {"status": "error", "message": "test-secret"}, "validation"),
    ],
)
def test_rejections_are_sanitized(
    settings: Settings, status_code: int, payload: dict[str, object], expected: str
) -> None:
    settings.twelve_data_enabled = True
    settings.twelve_data_api_key = SecretStr("test-secret")

    async def run() -> None:
        transport = httpx.MockTransport(
            lambda request: httpx.Response(status_code, json=payload)
        )
        async with httpx.AsyncClient(transport=transport) as client:
            result = await ConnectionChecks(settings, Database(settings)).check(client)
        component = next(c for c in result.components if c.id == "twelve_data")
        assert component.state == "unavailable"
        assert expected in component.message
        assert "test-secret" not in result.model_dump_json()

    asyncio.run(run())


def test_unconfigured_components_do_not_make_network_requests(
    settings: Settings,
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        pytest.fail("Unconfigured services must not make requests")

    async def run() -> None:
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            result = await ConnectionChecks(settings, Database(settings)).check(client)
            assert not any(c.state == "connected" for c in result.components)

    asyncio.run(run())


def test_public_bucket_is_not_reported_connected(settings: Settings) -> None:
    settings.supabase_url = "https://example.supabase.co"
    settings.supabase_secret_key = SecretStr("test-secret")

    async def run() -> None:
        transport = httpx.MockTransport(
            lambda request: httpx.Response(
                200, json={"id": "zyinv-storage", "public": True}
            )
        )
        async with httpx.AsyncClient(transport=transport) as client:
            result = await ConnectionChecks(settings, Database(settings)).check(client)
        assert (
            next(c for c in result.components if c.id == "storage").state
            == "unavailable"
        )

    asyncio.run(run())


def test_normal_startup_runs_one_connection_check(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    settings.app_env = "development"
    probe = AsyncMock(return_value=system_status(settings))
    monkeypatch.setattr(ConnectionChecks, "check", probe)
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/v1/health").status_code == 200
        assert client.get("/api/v1/system/status").status_code == 200
    probe.assert_awaited_once()


def test_expired_results_are_distinguished_from_unchecked(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    clock = [100.0]
    monkeypatch.setattr("app.modules.system.connections.monotonic", lambda: clock[0])
    settings.fred_enabled = True
    settings.fred_api_key = SecretStr("test-key")

    async def run() -> None:
        transport = httpx.MockTransport(
            lambda request: httpx.Response(200, json={"seriess": [{"id": "GDP"}]})
        )
        checker = ConnectionChecks(settings, Database(settings))
        async with httpx.AsyncClient(transport=transport) as client:
            await checker.check(client)
        clock[0] += 301
        component = next(c for c in checker.status().components if c.id == "fred")
        assert component.state == "stale"
        assert component.checked_at is not None

    asyncio.run(run())


@pytest.mark.parametrize(
    ("usable", "expected"), [(True, "connected"), (False, "unavailable")]
)
def test_yahoo_check_status(
    settings: Settings, monkeypatch: pytest.MonkeyPatch, usable: bool, expected: str
) -> None:
    from unittest.mock import Mock

    import pandas as pd

    history = Mock(return_value=pd.DataFrame({"Close": [100.0] if usable else []}))
    ticker = Mock(return_value=Mock(history=history))
    monkeypatch.setattr("app.providers.yahoo.yfinance.Ticker", ticker)
    settings.yfinance_enabled = True
    checker = ConnectionChecks(settings, Database(settings))

    def yahoo_state(status):
        return next(
            component.state
            for component in status.components
            if component.id == "yfinance"
        )

    assert yahoo_state(checker.status()) == "not_checked"

    async def run() -> None:
        assert yahoo_state(await checker.check()) == expected
        assert yahoo_state(await checker.check()) == expected

    asyncio.run(run())
    ticker.assert_called_once_with("AAPL")
    history.assert_called_once()


@pytest.mark.parametrize("http_status", [200, 401])
def test_mt5_authenticated_handshake(
    settings: Settings, monkeypatch: pytest.MonkeyPatch, http_status: int
) -> None:
    settings.mt5_enabled = True
    settings.mt5_mcp_api_key = SecretStr("test-mcp-key")
    original_client = httpx.AsyncClient

    def handler(request: httpx.Request) -> httpx.Response:
        assert str(request.url) == "http://127.0.0.1:22346/mcp"
        assert request.headers["Authorization"] == "Bearer test-mcp-key"
        assert b'"method":"initialize"' in request.content
        return httpx.Response(
            http_status,
            json={"jsonrpc": "2.0", "id": 1, "result": {"serverInfo": {"name": "MT5"}}},
        )

    def local_client(**kwargs):
        return original_client(transport=httpx.MockTransport(handler), **kwargs)

    monkeypatch.setattr(httpx, "AsyncClient", local_client)

    async def run() -> None:
        checker = ConnectionChecks(settings, Database(settings))
        result = await checker.check()
        mt5 = next(c for c in result.components if c.id == "mt5")
        assert mt5.state == ("connected" if http_status == 200 else "unavailable")
        assert "test-mcp-key" not in result.model_dump_json()
        if http_status == 200:
            assert "Broker login and market data have not been verified" in mt5.message
        else:
            assert "401" in mt5.message

    asyncio.run(run())
