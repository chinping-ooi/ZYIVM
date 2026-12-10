"""Official SEC/FRED research adapters. Network calls are explicit."""

from datetime import date
from typing import Any

import httpx

from app.common.errors import AppError
from app.core.config import Settings
from app.modules.research.schemas import FinancialReport, FredRequest

# Ordered documented US-GAAP concepts, with no cross-currency substitution.
TAGS = {
    "revenue": [
        "RevenueFromContractWithCustomerExcludingAssessedTax",
        "Revenues",
        "SalesRevenueNet",
    ],
    "net_income": ["NetIncomeLoss"],
    "eps": ["EarningsPerShareDiluted", "EarningsPerShareBasic"],
    "assets": ["Assets"],
    "equity": ["StockholdersEquity"],
    "debt": ["LongTermDebtCurrent", "LongTermDebtNoncurrent"],
    "cash": ["CashAndCashEquivalentsAtCarryingValue"],
    "operating_cash_flow": ["NetCashProvidedByUsedInOperatingActivities"],
    "capex": ["PaymentsToAcquirePropertyPlantAndEquipment"],
    "shares": ["CommonStockSharesOutstanding"],
    "dividend_per_share": [
        "CommonStockDividendsPerShareDeclared",
        "CommonStockDividendsPerShareCashPaid",
    ],
}
INSTANT = {"assets", "equity", "cash", "shares", "debt"}


async def official_json(client: httpx.AsyncClient, url: str, **kwargs: Any) -> dict:
    try:
        response = await client.get(url, **kwargs)
        response.raise_for_status()
        if len(response.content) > 40_000_000:
            raise AppError(
                "research_payload_limit",
                "Provider payload exceeds the supported limit.",
                422,
            )
        payload = response.json()
        if not isinstance(payload, dict):
            raise ValueError("Expected an object")
        return payload
    except (httpx.HTTPError, ValueError):
        raise AppError(
            "research_provider_error",
            (
                "Provider request failed. Check configuration, availability and "
                "access limits."
            ),
            502,
        ) from None


def parse_sec(
    payload: dict, cik: str, as_of: date
) -> tuple[list[FinancialReport], dict]:
    if str(payload.get("cik", "")).lstrip("0") != cik.lstrip("0"):
        raise ValueError("SEC company identity mismatch")
    taxonomy = payload.get("facts", {}).get("us-gaap", {})
    groups: dict[tuple[str, str, str, str], dict[str, object]] = {}
    rows: dict[str, list[tuple[str, dict, str]]] = {}
    for field, tags in TAGS.items():
        rows[field] = []
        for tag in tags:
            for unit, observations in taxonomy.get(tag, {}).get("units", {}).items():
                expected_unit = (
                    "shares"
                    if field == "shares"
                    else "USD/shares"
                    if field in ("eps", "dividend_per_share")
                    else "USD"
                )
                if unit != expected_unit:
                    continue
                for record in observations:
                    if record.get("form") not in ("10-K", "10-K/A", "10-Q", "10-Q/A"):
                        continue
                    if (
                        not record.get("filed")
                        or date.fromisoformat(record["filed"]) >= as_of
                    ):
                        continue
                    rows[field].append((unit, record, tag))
                    start, end = record.get("start"), record.get("end")
                    if field not in INSTANT and start and end and record.get("accn"):
                        days = (
                            date.fromisoformat(end) - date.fromisoformat(start)
                        ).days
                        annual = record["form"].startswith("10-K")
                        if (annual and 300 <= days <= 400) or (
                            not annual and 60 <= days <= 300
                        ):
                            key = (record["accn"], start, end, record["filed"])
                            groups[key] = {
                                "basis": "annual"
                                if annual
                                else "quarterly"
                                if days <= 110
                                else "ytd"
                            }
    reports = []
    provenance = {}
    for (accession, start, end, published), group in sorted(
        groups.items(), reverse=True
    )[:500]:
        values: dict[str, float | None] = {}
        chosen = {}
        for field, records in rows.items():
            matches = [
                (record, tag)
                for _, record, tag in records
                if record.get("accn") == accession
                and record.get("end") == end
                and record.get("filed") == published
                and (field in INSTANT or record.get("start") == start)
            ]
            # Debt needs both components. Do not treat one component as the total.
            if field == "debt":
                parts = {tag: float(record["val"]) for record, tag in matches}
                values[field] = (
                    sum(parts[tag] for tag in TAGS[field])
                    if all(tag in parts for tag in TAGS[field])
                    else None
                )
            else:
                match = matches[0] if matches else None
                values[field] = float(match[0]["val"]) if match else None
                if match:
                    chosen[field] = match[1]
        archive_id = accession.replace("-", "")
        source = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{archive_id}/"
        reports.append(
            FinancialReport.model_validate(
                {
                    "subject": f"CIK{cik.zfill(10)}",
                    "market": "US",
                    "period_start": start,
                    "period_end": end,
                    "published": published,
                    "basis": group["basis"],
                    "currency": "USD",
                    "source_url": source,
                    "revision": accession,
                    "values": values,
                }
            )
        )
        provenance[f"{accession}:{start}:{end}"] = chosen
    return reports, {
        "entity_name": payload.get("entityName"),
        "selected_tags": provenance,
    }


async def sec_reports(settings: Settings, cik: str, as_of: date) -> dict:
    if not settings.sec_edgar_enabled:
        raise AppError(
            "provider_disabled",
            "SEC EDGAR is disabled. Enable it in backend configuration.",
        )
    if not settings.sec_edgar_user_agent.strip():
        raise AppError(
            "provider_configuration_required",
            "Configure SEC_EDGAR_USER_AGENT in backend/.env.",
        )
    url = f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik.zfill(10)}.json"
    async with httpx.AsyncClient(timeout=30, follow_redirects=False) as client:
        payload = await official_json(
            client, url, headers={"User-Agent": settings.sec_edgar_user_agent}
        )
    try:
        reports, provenance = parse_sec(payload, cik, as_of)
    except (ValueError, KeyError, TypeError):
        raise AppError(
            "invalid_sec_data", "SEC facts could not be normalized.", 502
        ) from None
    if not reports:
        raise AppError(
            "financial_data_unavailable",
            (
                "No supported USD US-GAAP statements were available before the "
                "selected as-of date."
            ),
            422,
        )
    return {
        "reports": [r.model_dump(mode="json") for r in reports],
        "provenance": provenance,
        "source_url": url,
    }


async def fred_observations(settings: Settings, query: FredRequest) -> dict:
    if not settings.fred_enabled:
        raise AppError(
            "provider_disabled", "FRED is disabled. Enable it in backend configuration."
        )
    if not settings.fred_api_key.get_secret_value().strip():
        raise AppError(
            "provider_configuration_required", "Configure FRED_API_KEY in backend/.env."
        )
    params = {
        "api_key": settings.fred_api_key.get_secret_value(),
        "file_type": "json",
        "series_id": query.series_id,
        "realtime_start": query.as_of.isoformat(),
        "realtime_end": query.as_of.isoformat(),
    }
    async with httpx.AsyncClient(timeout=30) as client:
        metadata = await official_json(
            client, "https://api.stlouisfed.org/fred/series", params=params
        )
        data = await official_json(
            client,
            "https://api.stlouisfed.org/fred/series/observations",
            params={
                **params,
                "observation_start": query.start.isoformat(),
                "observation_end": query.end.isoformat(),
                "limit": 10000,
            },
        )
    try:
        series = metadata["seriess"][0]
        if series["id"] != query.series_id or int(data["count"]) > 10000:
            raise ValueError("Series identity or length mismatch")
        observations = [
            {
                "date": row["date"],
                "value": None if row["value"] == "." else float(row["value"]),
                "vintage_start": row.get("realtime_start"),
                "vintage_end": row.get("realtime_end"),
            }
            for row in data["observations"]
        ]
    except (ValueError, KeyError, TypeError, IndexError):
        raise AppError(
            "invalid_fred_data", "FRED observations could not be normalized.", 502
        ) from None
    return {
        "subject": query.series_id,
        "name": series["title"],
        "unit": series["units"],
        "frequency": series["frequency"],
        "vintage": query.as_of.isoformat(),
        "source_url": f"https://fred.stlouisfed.org/series/{query.series_id}",
        "observations": observations,
        "events": [],
        "availability": (
            "Vintage snapshot as known on this day. Original release timestamps "
            "are unavailable."
        ),
    }
