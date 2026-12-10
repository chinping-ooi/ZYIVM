"""Join stored financial snapshots to symbols and reuse financial_analysis.

A snapshot applies only when its subject equals the instrument symbol and every
report uses that same subject. Multiple providers are not mixed. SEC CIK
subjects are not translated into tickers.
"""

from dataclasses import dataclass, field
from datetime import date
from typing import Any, Literal

from pydantic import ValidationError

from app.modules.research.calculations import financial_analysis
from app.modules.research.schemas import FinancialReport

FUNDAMENTAL_FIELDS = (
    "market_cap",
    "pe",
    "pb",
    "ps",
    "revenue_growth_percent",
    "profit_margin_percent",
    "roe_percent",
    "roa_percent",
    "debt_to_equity",
    "free_cash_flow",
    "enterprise_value",
    "ev_ebitda",
    "dividend_yield_percent",
    "payout_ratio_percent",
    "peg",
)


FundamentalState = Literal["matched", "missing", "ambiguous", "invalid", "no_annual"]


@dataclass
class FundamentalMatch:
    status: FundamentalState
    statement_as_of: str
    provider: str | None = None
    snapshot_id: int | None = None
    period_end: str | None = None
    published: str | None = None
    currency: str | None = None
    metrics: dict[str, float | None] = field(default_factory=dict)


def match_fundamentals(
    rows: list[dict[str, Any]], symbol: str, as_of: date
) -> FundamentalMatch:
    found = [row for row in rows if row.get("subject") == symbol]
    result = FundamentalMatch(status="missing", statement_as_of=as_of.isoformat())
    if not found:
        return result
    providers = {row.get("provider") for row in found}
    if len(providers) != 1:
        result.status = "ambiguous"
        return result
    latest = max(found, key=lambda row: (row.get("retrieved_at"), row.get("id")))
    result.provider = latest.get("provider")
    snapshot_id = latest.get("id")
    result.snapshot_id = int(snapshot_id) if snapshot_id is not None else None
    payload = latest.get("payload")
    if isinstance(payload, str):
        return _invalid(result)
    if not isinstance(payload, dict):
        return _invalid(result)
    reports_raw = payload.get("reports")
    if not isinstance(reports_raw, list):
        return _invalid(result)
    try:
        reports = [FinancialReport.model_validate(report) for report in reports_raw]
        if any(report.subject != symbol for report in reports):
            return _invalid(result)
        analysis = financial_analysis(reports, as_of)
    except (ValidationError, ValueError, TypeError, KeyError):
        return _invalid(result)
    reports_out = analysis["reports"]
    if not isinstance(reports_out, list):
        return _invalid(result)
    annual = next(
        (
            report
            for report in reports_out
            if isinstance(report, dict) and report.get("basis") == "annual"
        ),
        None,
    )
    if not isinstance(annual, dict):
        result.status = "no_annual"
        return result
    metrics = annual.get("metrics")
    if not isinstance(metrics, dict):
        return _invalid(result)
    result.status = "matched"
    result.period_end = str(annual.get("period_end"))
    result.published = str(annual.get("published"))
    result.currency = str(annual.get("currency"))
    result.metrics = {name: _number(metrics.get(name)) for name in FUNDAMENTAL_FIELDS}
    return result


def _number(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value)


def _invalid(result: FundamentalMatch) -> FundamentalMatch:
    result.status = "invalid"
    result.metrics = {}
    return result
