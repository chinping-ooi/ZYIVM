"""Financial calculations v1.0. See docs/research/FUNDAMENTAL_MACRO.md."""

from datetime import date
from math import isfinite

from app.modules.research.schemas import FinancialReport, MacroSeries


def ratio(
    numerator: float | None, denominator: float | None, factor: float = 1
) -> float | None:
    if numerator is None or denominator is None or denominator <= 0:
        return None
    value = numerator / denominator * factor
    return value if isfinite(value) else None


def financial_analysis(
    reports: list[FinancialReport], as_of: date
) -> dict[str, object]:
    eligible = [r for r in reports if r.published < as_of and r.period_end <= as_of]
    revisions: dict[tuple[date, date, str], FinancialReport] = {}
    for report in sorted(eligible, key=lambda r: (r.published, r.revision)):
        revisions[(report.period_start, report.period_end, report.basis)] = report
    ordered = sorted(
        revisions.values(),
        key=lambda r: (r.period_end, r.basis, r.period_start),
        reverse=True,
    )
    rows = []
    for report in ordered:
        values = report.values
        previous = next(
            (
                candidate
                for candidate in ordered
                if candidate.basis == report.basis
                and candidate.currency == report.currency
                and 330 <= (report.period_end - candidate.period_end).days <= 400
                and 330 <= (report.period_start - candidate.period_start).days <= 400
                and abs(
                    (report.period_end - report.period_start).days
                    - (candidate.period_end - candidate.period_start).days
                )
                <= 15
            ),
            None,
        )
        prior = previous.values if previous else {}
        revenue, income = values.get("revenue"), values.get("net_income")
        debt, cash = values.get("debt"), values.get("cash")
        price = (
            values.get("price")
            if report.price_date and report.price_date < as_of
            else None
        )
        annual = report.basis == "annual"
        eps = values.get("eps") if annual else None
        dividend = values.get("dividend_per_share") if annual else None
        shares = values.get("shares")
        market_cap = (
            price * shares
            if price is not None and shares is not None and shares > 0
            else None
        )
        enterprise = (
            market_cap + debt - cash
            if market_cap is not None and debt is not None and cash is not None
            else None
        )
        eps_growth = ratio(eps, prior.get("eps"), 100)
        eps_growth = eps_growth - 100 if eps_growth is not None else None
        pe = ratio(price, eps)
        growth = ratio(revenue, prior.get("revenue"), 100)
        assets, old_assets = values.get("assets"), prior.get("assets")
        equity, old_equity = values.get("equity"), prior.get("equity")
        average_assets = (
            (assets + old_assets) / 2
            if assets is not None and old_assets is not None
            else None
        )
        average_equity = (
            (equity + old_equity) / 2
            if equity is not None and old_equity is not None
            else None
        )
        ocf, capex = values.get("operating_cash_flow"), values.get("capex")
        fcf = ocf - capex if ocf is not None and capex is not None else None
        metrics = {
            "revenue_growth_percent": growth - 100 if growth is not None else None,
            "profit_margin_percent": ratio(income, revenue, 100),
            "debt_to_equity": ratio(debt, values.get("equity")),
            "free_cash_flow": fcf,
            "roe_percent": ratio(income, average_equity, 100) if annual else None,
            "roa_percent": ratio(income, average_assets, 100) if annual else None,
            "market_cap": market_cap,
            "pe": pe,
            "pb": ratio(market_cap, values.get("equity")),
            "ps": ratio(market_cap, revenue) if annual else None,
            "enterprise_value": enterprise,
            "ev_ebitda": ratio(enterprise, values.get("ebitda")) if annual else None,
            "dividend_yield_percent": ratio(dividend, price, 100),
            "payout_ratio_percent": ratio(dividend, eps, 100),
            "peg": ratio(pe, eps_growth),
        }
        rows.append(
            {
                **report.model_dump(mode="json"),
                "metrics": metrics,
                "events": [
                    event.model_dump(mode="json")
                    for event in report.events
                    if event.announced < as_of
                ],
            }
        )
    return {
        "version": "1.0",
        "as_of": as_of.isoformat(),
        "reports": rows,
        "availability": "Publication dates become eligible the next UTC day.",
        "unavailable_reason": (
            "Missing source inputs, incomparable periods or invalid "
            "denominators produce N/A."
        ),
    }


def macro_analysis(series: MacroSeries, as_of: date) -> dict[str, object]:
    selected = {}
    for observation in sorted(
        series.observations, key=lambda r: (r.published, r.revision)
    ):
        if observation.published < as_of and observation.date <= as_of:
            selected[observation.date] = observation
    return {
        **series.model_dump(mode="json", exclude={"observations", "events"}),
        "as_of": as_of.isoformat(),
        "observations": [
            r.model_dump(mode="json") for _, r in sorted(selected.items())
        ],
        "events": [
            event.model_dump(mode="json")
            for event in series.events
            if event.announced < as_of
        ],
    }
