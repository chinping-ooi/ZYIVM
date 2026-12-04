import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.common.errors import AppError
from app.core.config import Settings
from app.core.database import Database, database_configuration_error
from app.main import create_app
from app.modules.system.service import provider_statuses
from app.storage.service import StorageService


def test_startup_and_status_without_credentials(client: TestClient) -> None:
    assert client.get("/api/v1/health").json()["status"] == "ok"
    response = client.get("/api/v1/system/status")
    assert response.status_code == 200
    components = {entry["id"]: entry for entry in response.json()["components"]}
    assert components["backend"]["state"] == "ready"
    assert components["database"]["state"] == "configuration_required"
    assert components["storage"]["state"] == "configuration_required"
    assert components["yfinance"]["state"] == "disabled"
    assert len(client.get("/api/v1/providers/status").json()["providers"]) == 5


def test_enabled_missing_credentials_does_not_prevent_startup(
    settings: Settings,
) -> None:
    settings.twelve_data_enabled = True
    settings.twelve_data_api_key = SecretStr("")
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/v1/health").status_code == 200
        providers = client.get("/api/v1/providers/status").json()["providers"]
        twelve_data = next(p for p in providers if p["id"] == "twelve_data")
        assert twelve_data["state"] == "configuration_required"


def test_explicit_check_endpoint_without_credentials(client: TestClient) -> None:
    response = client.post("/api/v1/system/check-connections")
    assert response.status_code == 200
    assert not any(c["state"] == "connected" for c in response.json()["components"])


def test_configured_does_not_mean_connected_or_expose_secrets(
    settings: Settings,
) -> None:
    settings.database_url = SecretStr("postgresql://local:secret-test@localhost/db")
    settings.supabase_url = "https://example.supabase.co"
    settings.supabase_secret_key = SecretStr("secret-storage-test")
    with TestClient(create_app(settings)) as client:
        response = client.get("/api/v1/system/status")
        assert "secret-test" not in response.text
        assert "secret-storage-test" not in response.text
        components = {entry["id"]: entry for entry in response.json()["components"]}
        assert components["database"]["state"] == "not_checked"
        assert components["storage"]["state"] == "not_checked"


@pytest.mark.parametrize("url", ["bad-value", "sqlite:///local.db", "postgresql://"])
def test_invalid_database_configuration_is_safe(settings: Settings, url: str) -> None:
    settings.database_url = SecretStr(url)
    assert database_configuration_error(settings) is not None
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/v1/health").status_code == 200


def test_database_is_lazy_and_disposable(settings: Settings) -> None:
    settings.database_url = SecretStr("postgresql://local:secret@localhost/db")
    database = Database(settings)
    engine = database.engine
    assert engine is database.engine
    assert engine.url.drivername == "postgresql+psycopg"
    database.dispose()


def test_provider_configuration_is_never_reported_as_ready(settings: Settings) -> None:
    settings.yfinance_enabled = True
    assert provider_statuses(settings)[0].state == "not_checked"


def test_cors_and_uniform_errors(client: TestClient) -> None:
    response = client.get("/api/v1/health", headers={"Origin": "http://127.0.0.1:5173"})
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:5173"
    response = client.get(
        "/api/v1/health", headers={"Origin": "https://untrusted.test"}
    )
    assert "access-control-allow-origin" not in response.headers
    assert client.get("/not-a-route").json()["error"]["code"] == "http_error"


def test_storage_configuration_error_has_safe_api_response(settings: Settings) -> None:
    app = create_app(settings)

    @app.get("/test-storage")
    def storage_operation() -> None:
        StorageService(settings).upload("datasets/test.csv", b"test", "text/csv")

    with TestClient(app) as client:
        response = client.get("/test-storage")
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "storage_configuration_required"


@pytest.mark.parametrize("path", ["../secret", "/absolute", "a/../b", "a\\b", "a//b"])
def test_unsafe_storage_paths_rejected_without_network(
    settings: Settings, path: str
) -> None:
    with pytest.raises(AppError) as captured:
        StorageService(settings).upload(path, b"test", "text/csv")
    assert captured.value.code == "invalid_storage_path"


def test_malformed_storage_url_does_not_break_status(settings: Settings) -> None:
    settings.supabase_url = "https://["
    settings.supabase_secret_key = SecretStr("test-only")
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/v1/system/status").status_code == 200
