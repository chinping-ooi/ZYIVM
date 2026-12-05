import asyncio
import json
from datetime import UTC, datetime
from time import monotonic
from urllib.parse import quote

import httpx
from sqlalchemy import text

from app.core.config import Settings
from app.core.database import Database
from app.modules.system.schemas import ComponentStatus, SystemStatus
from app.modules.system.service import system_status
from app.providers.yahoo import check_yahoo_history


class ConnectionChecks:
    """Explicit, read-only probes. Cache results to avoid consuming API quotas."""

    def __init__(self, settings: Settings, database: Database) -> None:
        self.settings = settings
        self.database = database
        self._results: dict[str, ComponentStatus] = {}
        self._last_check = float("-inf")
        self._lock = asyncio.Lock()

    def status(self) -> SystemStatus:
        status = system_status(self.settings)
        for index, component in enumerate(status.components):
            if component.state != "not_checked" or component.id not in self._results:
                continue
            result = self._results[component.id]
            if monotonic() - self._last_check >= 300:
                result = result.model_copy(
                    update={
                        "state": "stale",
                        "message": "Last connection check expired. Check again.",
                    }
                )
            status.components[index] = result
        return status

    async def check(self, client: httpx.AsyncClient | None = None) -> SystemStatus:
        async with self._lock:
            if monotonic() - self._last_check < 60:
                return self.status()
            if client is None:
                async with httpx.AsyncClient(
                    timeout=httpx.Timeout(8), follow_redirects=False
                ) as local_client:
                    await self._check_components(local_client)
            else:
                await self._check_components(client)
            self._last_check = monotonic()
            return self.status()

    async def _check_components(self, client: httpx.AsyncClient) -> None:
        components = system_status(self.settings).components
        candidates = [
            component
            for component in components
            if component.state == "not_checked"
            and component.id
            in {
                "database",
                "storage",
                "yfinance",
                "mt5",
                "twelve_data",
                "sec_edgar",
                "fred",
            }
        ]
        results = await asyncio.gather(
            *(self._probe(component, client) for component in candidates)
        )
        self._results = {result.id: result for result in results}

    async def _probe(
        self, component: ComponentStatus, client: httpx.AsyncClient
    ) -> ComponentStatus:
        state = "connected"
        message = "Read-only API check succeeded. Data synchronization is not enabled."
        try:
            if component.id == "database":
                await asyncio.wait_for(asyncio.to_thread(self._check_database), 10)
                message = "PostgreSQL SELECT 1 succeeded. No tables were changed."
            elif component.id == "mt5":
                key = self.settings.mt5_mcp_api_key.get_secret_value().strip()
                async with httpx.AsyncClient(
                    timeout=5, trust_env=False, follow_redirects=False
                ) as mt5_client:
                    response = await mt5_client.post(
                        "http://127.0.0.1:22346/mcp",
                        headers={
                            "Authorization": f"Bearer {key}",
                            "Accept": "application/json, text/event-stream",
                        },
                        json={
                            "jsonrpc": "2.0",
                            "id": 1,
                            "method": "initialize",
                            "params": {
                                "protocolVersion": "2025-03-26",
                                "capabilities": {},
                                "clientInfo": {"name": "Zyrels", "version": "0.1"},
                            },
                        },
                    )
                    response.raise_for_status()
                    if "text/event-stream" in response.headers.get("content-type", ""):
                        payload = next(
                            (
                                json.loads(line[5:].strip())
                                for line in response.text.splitlines()
                                if line.startswith("data:")
                            ),
                            {},
                        )
                    else:
                        payload = response.json()
                    result = (
                        payload.get("result", {}) if isinstance(payload, dict) else {}
                    )
                    if not isinstance(result, dict) or not result.get("serverInfo"):
                        state = "unavailable"
                        message = "MT5 MCP handshake failed validation."
                    else:
                        message = (
                            "MT5 terminal MCP authenticated. "
                            "Broker login and market data have not been verified."
                        )
            elif component.id == "yfinance":
                if await asyncio.wait_for(asyncio.to_thread(check_yahoo_history), 10):
                    message = "Yahoo Finance returned an AAPL daily history sample."
                else:
                    state = "unavailable"
                    message = "Yahoo Finance returned no usable AAPL daily history."
            else:
                response = await self._request(component.id, client)
                response.raise_for_status()
                payload = response.json()
                if not isinstance(payload, dict) or not self._valid_payload(
                    component.id, payload
                ):
                    state = "unavailable"
                    message = (
                        "API response did not pass validation. Check configuration."
                    )
                elif component.id == "storage":
                    message = (
                        "Storage credentials and private bucket verified (read-only)."
                    )
        except httpx.HTTPStatusError as error:
            state = "unavailable"
            code = error.response.status_code
            message = {
                401: "Credentials rejected by provider (HTTP 401).",
                403: "Provider denied access (HTTP 403). Check permissions or policy.",
                404: "Resource not found (HTTP 404). Check the resource or bucket.",
                429: "Provider rate limit reached (HTTP 429). Retry later.",
            }.get(code, f"Provider check failed (HTTP {code}).")
        except (httpx.TimeoutException, TimeoutError):
            state = "unavailable"
            message = "Connection check timed out. Retry later."
        except Exception:
            # Never expose raw exceptions: URLs may contain API keys or DB passwords.
            state = "unavailable"
            message = (
                "Connection check failed. Check network and backend configuration."
            )
        return component.model_copy(
            update={
                "state": state,
                "message": message,
                "checked_at": datetime.now(UTC),
            }
        )

    def _check_database(self) -> None:
        with self.database.engine.connect() as connection:
            connection.execute(text("SELECT 1"))

    async def _request(
        self, provider_id: str, client: httpx.AsyncClient
    ) -> httpx.Response:
        settings = self.settings
        if provider_id == "storage":
            key = settings.supabase_secret_key.get_secret_value().strip()
            bucket = quote(settings.supabase_storage_bucket, safe="")
            return await client.get(
                f"{settings.supabase_url.rstrip('/')}/storage/v1/bucket/{bucket}",
                headers={"apikey": key, "Authorization": f"Bearer {key}"},
            )
        if provider_id == "twelve_data":
            key = settings.twelve_data_api_key.get_secret_value().strip()
            return await client.get(
                "https://api.twelvedata.com/api_usage",
                headers={"Authorization": f"apikey {key}"},
            )
        if provider_id == "sec_edgar":
            return await client.get(
                "https://data.sec.gov/submissions/CIK0000320193.json",
                headers={"User-Agent": settings.sec_edgar_user_agent},
            )
        return await client.get(
            "https://api.stlouisfed.org/fred/series",
            params={
                "series_id": "GDP",
                "file_type": "json",
                "api_key": settings.fred_api_key.get_secret_value().strip(),
            },
        )

    def _valid_payload(self, provider_id: str, payload: dict[str, object]) -> bool:
        if provider_id == "storage":
            return (
                payload.get("id") == self.settings.supabase_storage_bucket
                and payload.get("public") is False
            )
        if provider_id == "twelve_data":
            return (
                payload.get("status") != "error"
                and isinstance(payload.get("current_usage"), (int, float))
                and isinstance(payload.get("plan_limit"), (int, float))
            )
        if provider_id == "sec_edgar":
            return str(payload.get("cik", "")).lstrip("0") == "320193"
        series = payload.get("seriess")
        return (
            isinstance(series, list)
            and bool(series)
            and isinstance(series[0], dict)
            and series[0].get("id") == "GDP"
        )
