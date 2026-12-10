from datetime import UTC, datetime
from datetime import date as Date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator


class FinancialReport(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    subject: str = Field(min_length=1, max_length=80)
    market: Literal["US", "MY"]
    period_start: Date
    period_end: Date
    published: Date
    basis: Literal["annual", "quarterly", "ytd"]
    currency: str = Field(pattern=r"^[A-Z]{3}$")
    source_url: HttpUrl
    revision: str = Field(min_length=1, max_length=100)
    values: dict[str, float | None]
    price_date: Date | None = None
    events: list["ResearchEvent"] = Field(default_factory=list, max_length=500)

    @model_validator(mode="after")
    def valid_dates(self) -> "FinancialReport":
        if self.period_start > self.period_end or self.published < self.period_end:
            raise ValueError("Require period_start <= period_end <= publication date")
        allowed = {
            "revenue",
            "net_income",
            "eps",
            "assets",
            "equity",
            "debt",
            "cash",
            "operating_cash_flow",
            "capex",
            "ebitda",
            "shares",
            "price",
            "dividend_per_share",
        }
        if self.values.keys() - allowed:
            raise ValueError("Unsupported financial field")
        if any(
            value is not None and abs(value) > 1e18 for value in self.values.values()
        ):
            raise ValueError("Financial value outside supported range")
        if self.values.get("price") is not None and self.price_date is None:
            raise ValueError("Price requires an explicit price_date")
        if (
            self.basis == "annual"
            and not 300 <= (self.period_end - self.period_start).days <= 400
        ):
            raise ValueError("Annual report duration must be 300–400 days")
        return self


class ResearchEvent(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    kind: Literal["dividend", "split", "earnings", "central_bank"]
    name: str = Field(min_length=1, max_length=150)
    announced: Date
    effective: Date
    actual: float | None = None
    expected: float | None = None
    previous: float | None = None
    unit: str = Field(min_length=1, max_length=80)
    revision: str = Field(min_length=1, max_length=100)
    source_url: HttpUrl


class MacroObservation(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    date: Date
    published: Date
    value: float | None
    revision: str = Field(min_length=1, max_length=100)


class MacroSeries(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    subject: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=200)
    unit: str = Field(min_length=1, max_length=80)
    frequency: str = Field(min_length=1, max_length=80)
    source_url: HttpUrl
    observations: list[MacroObservation] = Field(max_length=10000)
    events: list[ResearchEvent] = Field(default_factory=list, max_length=500)


class ResearchImport(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["financial", "macro"]
    reports: list[FinancialReport] = Field(default_factory=list, max_length=500)
    macro: MacroSeries | None = None

    @model_validator(mode="after")
    def validate_content(self) -> "ResearchImport":
        if self.kind == "financial":
            if not self.reports or self.macro:
                raise ValueError("Financial import requires reports only")
            identities = {(r.subject, r.market, r.currency) for r in self.reports}
            if len(identities) != 1:
                raise ValueError("Import one company, market and currency per snapshot")
        elif self.macro is None or self.reports:
            raise ValueError("Macro import requires a macro series only")
        return self


class SecRequest(BaseModel):
    cik: str = Field(pattern=r"^\d{1,10}$")
    as_of: Date

    @model_validator(mode="after")
    def past(self) -> "SecRequest":
        if self.as_of > datetime.now(UTC).date():
            raise ValueError("As-of date must not be in the future")
        return self


class FredRequest(BaseModel):
    series_id: str = Field(pattern=r"^[A-Za-z0-9_]{1,80}$")
    start: Date
    end: Date
    as_of: Date

    @model_validator(mode="after")
    def past(self) -> "FredRequest":
        if not self.start <= self.end <= self.as_of <= datetime.now(UTC).date():
            raise ValueError("Require start <= end <= as_of <= today")
        return self
