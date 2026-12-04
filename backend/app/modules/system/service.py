from datetime import UTC, datetime

from app.core.config import Settings
from app.core.database import database_configuration_error
from app.modules.system.schemas import ComponentState, ComponentStatus, SystemStatus
from app.storage.service import storage_configuration_error

VERSION = "0.1.0"


def provider_statuses(settings: Settings) -> list[ComponentStatus]:
    definitions = [
        ("yfinance", "Yahoo Finance", settings.yfinance_enabled, True),
        (
            "mt5",
            "MetaTrader 5",
            settings.mt5_enabled,
            bool(
                settings.mt5_terminal_path.strip()
                and settings.mt5_login.strip()
                and settings.mt5_password.get_secret_value().strip()
                and settings.mt5_server.strip()
            ),
        ),
        (
            "twelve_data",
            "Twelve Data",
            settings.twelve_data_enabled,
            bool(settings.twelve_data_api_key.get_secret_value().strip()),
        ),
        (
            "sec_edgar",
            "SEC EDGAR",
            settings.sec_edgar_enabled,
            bool(settings.sec_edgar_user_agent.strip()),
        ),
        (
            "fred",
            "FRED",
            settings.fred_enabled,
            bool(settings.fred_api_key.get_secret_value().strip()),
        ),
    ]
    result: list[ComponentStatus] = []
    for provider_id, name, enabled, configured in definitions:
        state: ComponentState
        if not enabled:
            state = "disabled"
            message = "Disabled in backend configuration."
        elif not configured:
            state = "configuration_required"
            message = "Required provider configuration is missing."
        else:
            state = "not_checked"
            message = "Configuration present. Connection not verified."
        result.append(
            ComponentStatus(id=provider_id, name=name, state=state, message=message)
        )
    return result


def system_status(settings: Settings) -> SystemStatus:
    components = [
        ComponentStatus(
            id="backend",
            name="FastAPI Backend",
            state="ready",
            message="Local API is running.",
        )
    ]
    for component_id, name, error in [
        ("database", "Supabase Database", database_configuration_error(settings)),
        ("storage", "Supabase Storage", storage_configuration_error(settings)),
    ]:
        components.append(
            ComponentStatus(
                id=component_id,
                name=name,
                state="configuration_required" if error else "not_checked",
                message=error or "Configuration present. Connection not verified.",
            )
        )
    return SystemStatus(
        app_name=settings.app_name,
        version=VERSION,
        phase="Phase 01 · Foundation",
        timezone=settings.app_timezone,
        checked_at=datetime.now(UTC),
        components=components + provider_statuses(settings),
    )
