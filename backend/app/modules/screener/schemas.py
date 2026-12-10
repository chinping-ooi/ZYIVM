from datetime import UTC, date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.providers.base import PriceBasis, Timeframe

MarketName = Literal["us_stock", "my_stock", "other"]
TrendName = Literal["bullish", "bearish", "mixed"]
EmaStatusName = Literal[
    "price_above_ema20",
    "price_below_ema20",
    "crossed_above",
    "crossed_below",
]
SeriesStatus = Literal["ready", "history_limit", "no_closed_bar", "invalid"]
FundamentalStatus = Literal[
    "matched",
    "missing",
    "ambiguous",
    "invalid",
    "no_annual",
]
SortName = Literal["symbol", "close", "rsi", "volume", "volatility", "as_of"]


class ScreenFilters(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    timeframe: Timeframe = Timeframe.D1
    market: MarketName | None = None
    exchange: str | None = Field(default=None, max_length=16)
    provider_id: str | None = Field(default=None, max_length=64)
    price_basis: PriceBasis | None = None
    query: str = Field(default="", max_length=64)
    trend: TrendName | None = None
    ema_status: EmaStatusName | None = None
    rsi_min: float | None = Field(default=None, ge=0, le=100)
    rsi_max: float | None = Field(default=None, ge=0, le=100)
    price_min: float | None = Field(default=None, ge=0)
    price_max: float | None = Field(default=None, ge=0)
    volume_min: float | None = Field(default=None, ge=0)
    volume_max: float | None = Field(default=None, ge=0)
    volatility_min: float | None = Field(default=None, ge=0)
    volatility_max: float | None = Field(default=None, ge=0)
    market_cap_min: float | None = Field(default=None, ge=0)
    market_cap_max: float | None = Field(default=None, ge=0)
    pe_min: float | None = Field(default=None, ge=0)
    pe_max: float | None = Field(default=None, ge=0)
    pb_min: float | None = Field(default=None, ge=0)
    pb_max: float | None = Field(default=None, ge=0)
    ps_min: float | None = Field(default=None, ge=0)
    ps_max: float | None = Field(default=None, ge=0)
    revenue_growth_min: float | None = None
    revenue_growth_max: float | None = None
    profit_margin_min: float | None = None
    profit_margin_max: float | None = None
    roe_min: float | None = None
    roe_max: float | None = None
    debt_to_equity_min: float | None = Field(default=None, ge=0)
    debt_to_equity_max: float | None = Field(default=None, ge=0)
    fundamental_as_of: date | None = None
    indicator_period: int = Field(default=20, ge=2, le=500)
    sort: SortName = "symbol"
    descending: bool = False

    @model_validator(mode="after")
    def validate_bounds(self) -> "ScreenFilters":
        pairs = (
            ("RSI", self.rsi_min, self.rsi_max),
            ("Price", self.price_min, self.price_max),
            ("Volume", self.volume_min, self.volume_max),
            ("Volatility", self.volatility_min, self.volatility_max),
            ("Market cap", self.market_cap_min, self.market_cap_max),
            ("P/E", self.pe_min, self.pe_max),
            ("P/B", self.pb_min, self.pb_max),
            ("P/S", self.ps_min, self.ps_max),
            ("Revenue growth", self.revenue_growth_min, self.revenue_growth_max),
            ("Profit margin", self.profit_margin_min, self.profit_margin_max),
            ("ROE", self.roe_min, self.roe_max),
            ("Debt/equity", self.debt_to_equity_min, self.debt_to_equity_max),
        )
        for label, low, high in pairs:
            if low is not None and high is not None and low > high:
                raise ValueError(f"{label} minimum cannot exceed its maximum")
        if (
            self.fundamental_as_of is not None
            and self.fundamental_as_of > datetime.now(UTC).date()
        ):
            raise ValueError("Fundamental as-of date must not be in the future")
        self.exchange = (self.exchange or "").strip().upper() or None
        self.provider_id = (self.provider_id or "").strip() or None
        self.query = self.query.strip()
        return self


class ScreenRow(BaseModel):
    instrument_id: str
    symbol: str
    name: str
    exchange: str
    asset_class: str
    currency: str
    market: MarketName
    provider_id: str
    timeframe: str
    price_basis: str
    candle_count: int
    updated_at: datetime
    as_of: datetime | None
    close: float | None
    volume: float | None
    rsi: float | None
    volatility_percent: float | None
    trend: TrendName | None
    ema_status: list[str]
    missing: list[str]
    status: SeriesStatus
    fundamental_status: FundamentalStatus
    fundamental_provider: str | None
    fundamental_snapshot_id: int | None
    fundamental_period_end: str | None
    fundamental_published: str | None
    fundamental_currency: str | None
    fundamental_metrics: dict[str, float | None]


class OmittedFilter(BaseModel):
    name: str
    reason: str


class ScreenScope(BaseModel):
    timeframe: str
    market: str | None
    exchange: str | None
    provider_id: str | None
    price_basis: str | None
    query: str
    indicator_period: int
    fundamental_as_of: date
    synced_series: int
    evaluated_series: int
    matched_count: int
    incomplete_count: int
    excluded_count: int
    storage_timezone: str = "UTC"
    display_timezone: str = "Asia/Kuala_Lumpur"
    evaluated_at: datetime
    note: str


class ScreenEngine(BaseModel):
    indicators: str = "1.0"
    ema_intelligence: str
    fundamentals: str = "1.0"
    indicator_period: int


class ScreenResult(BaseModel):
    scope: ScreenScope
    engine: ScreenEngine
    omitted_filters: list[OmittedFilter]
    matched: list[ScreenRow]
    incomplete: list[ScreenRow]


class SavedScreenWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    filters: ScreenFilters


class SavedScreen(BaseModel):
    name: str
    filters: ScreenFilters | None
    valid: bool
    created_at: datetime
    updated_at: datetime
