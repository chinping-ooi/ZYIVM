from datetime import date
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field, field_validator, model_validator

from app.providers.base import PriceBasis, Timeframe


class SyncRequest(BaseModel):
    market: Literal["US", "MY"] = "US"
    timeframe: Timeframe = Timeframe.D1
    symbol: str = Field(pattern=r"^[A-Z0-9][A-Z0-9.-]{0,14}$")
    start: date
    end: date

    @model_validator(mode="after")
    def validate_range(self) -> "SyncRequest":
        if self.start >= self.end or (self.end - self.start).days > 3660:
            raise ValueError("Use an increasing range of at most 3660 days")
        return self


class SyncResult(BaseModel):
    market: Literal["US", "MY"] = "US"
    source_timeframe: Timeframe = Timeframe.D1
    processing_version: str = "stock-history-1.0"
    instrument_id: str
    provider_id: str = "yfinance"
    timeframe: str = "1D"
    price_basis: str = "split_adjusted"
    received: int
    written: int
    issues: list[str] = Field(default_factory=list)


class ImportMapping(BaseModel):
    source: str = Field(pattern=r"^import:[a-z0-9][a-z0-9_-]{0,39}$")
    symbol: str = Field(pattern=r"^[A-Z0-9][A-Z0-9.-]{0,14}$")
    exchange: Literal["XNAS", "XNYS", "XASE", "XKLS"]
    timeframe: Timeframe
    price_basis: Literal[
        PriceBasis.RAW, PriceBasis.SPLIT_ADJUSTED, PriceBasis.TOTAL_RETURN_ADJUSTED
    ]
    is_closed: bool
    source_timezone: str
    timestamp_column: str = "timestamp"
    open_column: str = "open"
    high_column: str = "high"
    low_column: str = "low"
    close_column: str = "close"
    volume_column: str | None = "volume"

    @field_validator("source_timezone")
    @classmethod
    def validate_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (KeyError, ValueError) as error:
            raise ValueError("Invalid IANA timezone") from error
        return value


class ImportResult(BaseModel):
    timeframe: Timeframe
    price_basis: PriceBasis
    instrument_id: str
    provider_id: str
    received: int
    written: int
    failed: int
    duplicates: int
    issues: list[str]


class IncrementalSyncRequest(BaseModel):
    market: Literal["US", "MY"] = "US"
    timeframe: Timeframe = Timeframe.D1
    symbol: str = Field(pattern=r"^[A-Z0-9][A-Z0-9.-]{0,14}$")
    end: date
