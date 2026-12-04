import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from pydantic_settings import SettingsConfigDict

from app.core.config import Settings
from app.main import create_app


class TestSettings(Settings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore")


@pytest.fixture
def settings() -> Settings:
    # Explicit values prevent a developer's real .env from affecting the suite.
    return TestSettings(
        app_env="test",
        database_url=SecretStr(""),
        supabase_url="",
        supabase_secret_key=SecretStr(""),
        yfinance_enabled=False,
        mt5_enabled=False,
        twelve_data_enabled=False,
        sec_edgar_enabled=False,
        fred_enabled=False,
    )


@pytest.fixture
def client(settings: Settings):
    with TestClient(create_app(settings)) as test_client:
        yield test_client
