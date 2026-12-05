from functools import lru_cache
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Load backend-only configuration without requiring external services."""

    model_config = SettingsConfigDict(
        env_file=BACKEND_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Zyrels Investment"
    app_env: Literal["development", "test", "production"] = "development"
    app_host: Literal["127.0.0.1"] = "127.0.0.1"
    app_port: int = Field(default=8000, ge=1, le=65535)
    app_timezone: str = "Asia/Kuala_Lumpur"
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    database_url: SecretStr = SecretStr("")
    db_table_prefix: Literal["zyinv_"] = "zyinv_"
    supabase_url: str = ""
    supabase_secret_key: SecretStr = SecretStr("")
    supabase_storage_bucket: str = "zyinv-storage"
    yfinance_enabled: bool = False
    twelve_data_enabled: bool = False
    twelve_data_api_key: SecretStr = SecretStr("")
    twelve_data_minute_limit: int = Field(default=8, gt=0)
    twelve_data_daily_limit: int = Field(default=800, gt=0)
    mt5_mcp_api_key: SecretStr = SecretStr("")
    mt5_enabled: bool = False
    mt5_terminal_path: str = ""
    mt5_login: str = ""
    mt5_password: SecretStr = SecretStr("")
    mt5_server: str = ""
    sec_edgar_enabled: bool = False
    sec_edgar_user_agent: str = ""
    fred_enabled: bool = False
    fred_api_key: SecretStr = SecretStr("")
    background_sync_enabled: bool = False

    @field_validator("app_timezone")
    @classmethod
    def validate_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as error:
            raise ValueError("APP_TIMEZONE must be a valid IANA timezone") from error
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
