from abc import ABC, abstractmethod
from datetime import UTC, datetime
from decimal import Decimal
from enum import StrEnum

from pydantic import BaseModel, ConfigDict, model_validator


class Timeframe(StrEnum):
    M1 = "1m"
    M5 = "5m"
    M15 = "15m"
    M30 = "30m"
    H1 = "1H"
    H2 = "2H"
    H4 = "4H"
    D1 = "1D"
    W1 = "1W"
    MN1 = "1M"


class PriceBasis(StrEnum):
    RAW = "raw"
    SPLIT_ADJUSTED = "split_adjusted"
    TOTAL_RETURN_ADJUSTED = "total_return_adjusted"
    BID = "bid"
    ASK = "ask"
    MID = "mid"


class Candle(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    instrument_id: str
    provider_id: str
    timeframe: Timeframe
    price_basis: PriceBasis
    open_time: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: Decimal | None = None
    is_closed: bool

    @model_validator(mode="after")
    def validate_market_values(self) -> "Candle":
        if self.open_time.utcoffset() is None:
            raise ValueError("Candle timestamp must be timezone-aware")
        self.open_time = self.open_time.astimezone(UTC)
        if (
            not self.low
            <= min(self.open, self.close)
            <= max(self.open, self.close)
            <= self.high
        ):
            raise ValueError("Invalid OHLC relationships")
        if self.volume is not None and self.volume < 0:
            raise ValueError("Volume cannot be negative")
        return self


class ProviderInstrument(BaseModel):
    instrument_id: str
    provider_symbol: str
    name: str
    exchange: str | None = None
    currency: str
    timezone: str | None = None


class DataProvider(ABC):
    """Shared historical-data boundary. Concrete adapters start in Phase 02."""

    provider_id: str

    @abstractmethod
    async def search(self, query: str) -> list[ProviderInstrument]: ...

    @abstractmethod
    async def history(
        self,
        instrument: ProviderInstrument,
        timeframe: Timeframe,
        start: datetime,
        end: datetime,
        price_basis: PriceBasis,
    ) -> list[Candle]: ...
