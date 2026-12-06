from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.providers.base import PriceBasis, Timeframe

EntryRule = Literal["ema_cross", "ema_alignment", "ema_flip"]


class Strategy(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    entry: EntryRule = "ema_cross"
    exit: Literal["ema_cross", "ema_alignment", "ema_flip", "risk_only"] = "ema_cross"
    fast: Annotated[int, Field(ge=2, le=499)] = 5
    slow: Annotated[int, Field(ge=3, le=500)] = 20
    atr_period: Annotated[int, Field(ge=2, le=500)] = 20
    stop: Literal["fixed", "atr", "structure"] = "fixed"
    stop_percent: Annotated[float, Field(gt=0, lt=100)] = 3
    atr_multiple: Annotated[float, Field(gt=0, le=50)] = 2
    target: Literal["fixed", "reward_risk", "dynamic", "none"] = "reward_risk"
    target_percent: Annotated[float, Field(gt=0, le=1000)] = 6
    reward_risk: Annotated[float, Field(gt=0, le=100)] = 2
    sizing: Literal["cash", "risk"] = "cash"
    allocation_percent: Annotated[float, Field(gt=0, le=100)] = 100
    risk_percent: Annotated[float, Field(gt=0, le=100)] = 1

    @model_validator(mode="after")
    def validate_periods(self) -> "Strategy":
        if self.fast >= self.slow:
            raise ValueError("Fast EMA must be shorter than slow EMA")
        return self


class BacktestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    instrument_id: int = Field(gt=0)
    provider_id: str = Field(min_length=1, max_length=80)
    timeframe: Timeframe
    price_basis: PriceBasis
    start: date
    end: date
    capital: Annotated[float, Field(ge=1, le=1e12)] = 10000
    commission_bps: Annotated[float, Field(ge=0, le=500)] = 5
    spread_bps: Annotated[float, Field(ge=0, le=500)] = 2
    slippage_bps: Annotated[float, Field(ge=0, le=500)] = 2
    holdout_percent: Annotated[int, Field(ge=0, le=80)] = 0
    validation_folds: Annotated[int, Field(ge=1, le=5)] = 1
    strategy: Strategy = Field(default_factory=lambda: Strategy())

    @model_validator(mode="after")
    def validate_range(self) -> "BacktestRequest":
        if self.start > self.end or self.end == date.max:
            raise ValueError("Invalid backtest date range")
        if not self.holdout_percent and self.validation_folds != 1:
            raise ValueError("Validation folds require a holdout")
        return self
