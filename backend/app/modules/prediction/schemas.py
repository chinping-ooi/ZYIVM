from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.providers.base import PriceBasis, Timeframe

TargetName = Literal["price_direction", "ema_flip_success"]
ProbabilityStatus = Literal["not_calibrated", "calibrated"]
EvaluationStatus = Literal["pending", "evaluated", "unavailable"]


class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    instrument_id: int = Field(gt=0)
    provider_id: str = Field(min_length=1, max_length=80)
    timeframe: Timeframe
    price_basis: PriceBasis
    target: TargetName
    horizon_bars: int = Field(ge=1, le=500)
    min_train_labels: int = Field(ge=1, le=5000)
    test_bars: int = Field(ge=1, le=500)
    maximum_bars: int = Field(default=30, ge=1, le=500)
    strict_order: bool = False
    minimum_separation: float = Field(default=0, ge=0, le=100)
    outcome_target: float = Field(default=2, gt=0, le=1000)

    @model_validator(mode="after")
    def price_direction_has_no_flip_rules(self) -> "PredictionRequest":
        flip_rules = (
            self.maximum_bars,
            self.strict_order,
            self.minimum_separation,
            self.outcome_target,
        )
        if self.target == "price_direction" and flip_rules != (30, False, 0, 2):
            raise ValueError("Flip rules apply only to EMA Flip success.")
        return self


class OmittedTarget(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    reason: str


class FoldMetric(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fold: int
    train_labels: int
    test_labels: int
    ties: int
    accuracy: float | None
    frequency_brier: float | None
    precision: dict[str, float | None]
    recall: dict[str, float | None]
    frequency: dict[str, float]
    sufficient: bool
    warning: str | None


class RunMetrics(BaseModel):
    model_config = ConfigDict(extra="forbid")

    folds: list[FoldMetric]
    test_labels: int
    pending: int
    evaluated: int
    sample_warning: str | None
    probability_note: str
    omitted_targets: list[OmittedTarget]


class PredictionPoint(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: int
    as_of: datetime
    horizon_bars: int
    predicted_class: str | None
    historical_frequency: dict[str, float]
    probability: float | None
    probability_status: ProbabilityStatus
    evaluation_status: EvaluationStatus
    fold: int | None
    actual_class: str | None = None
    outcome_time: datetime | None = None
    correct: bool | None = None


class PredictionRun(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: int
    model_version: str
    target: TargetName
    target_definition: dict[str, Any]
    horizon_bars: int
    instrument_id: int
    symbol: str | None
    exchange: str | None
    provider_id: str
    timeframe: str
    price_basis: str
    dataset_fingerprint: str
    dataset_version: str
    candle_count: int
    parameters: dict[str, Any]
    metrics: RunMetrics
    created_at: datetime
    predictions: list[PredictionPoint]


class RunSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: int
    model_version: str
    target: TargetName
    horizon_bars: int
    instrument_id: int
    symbol: str | None
    exchange: str | None
    provider_id: str
    timeframe: str
    price_basis: str
    dataset_version: str
    candle_count: int
    created_at: datetime
    test_labels: int
    pending: int
    evaluated: int
    sample_warning: str | None
    probability_note: str
