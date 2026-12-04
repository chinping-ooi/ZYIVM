from datetime import datetime
from typing import Literal

from pydantic import BaseModel

ComponentState = Literal[
    "ready",
    "disabled",
    "configuration_required",
    "not_checked",
    "connected",
    "unavailable",
    "stale",
]


class ComponentStatus(BaseModel):
    id: str
    name: str
    state: ComponentState
    message: str
    checked_at: datetime | None = None


class SystemStatus(BaseModel):
    app_name: str
    version: str
    phase: str
    timezone: str
    checked_at: datetime
    components: list[ComponentStatus]


class ProviderStatuses(BaseModel):
    checked_at: datetime
    providers: list[ComponentStatus]
