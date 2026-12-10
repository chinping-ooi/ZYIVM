import asyncio
from datetime import date
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError

from app.core.config import Settings
from app.modules.research.calculations import financial_analysis, macro_analysis
from app.modules.research.providers import fred_observations, parse_sec
from app.modules.research.schemas import (
    FinancialReport,
    FredRequest,
    MacroSeries,
    ResearchImport,
)


def report(**changes: Any) -> FinancialReport:
    return FinancialReport.model_validate(
        {
            "subject": "TEST",
            "market": "MY",
            "period_start": "2024-01-01",
            "period_end": "2024-12-31",
            "published": "2025-03-01",
            "basis": "annual",
            "currency": "MYR",
            "source_url": "https://www.bursamalaysia.com/",
            "revision": "original",
            "price_date": "2025-03-01",
            "values": {
                "revenue": 1000,
                "net_income": 100,
                "eps": 2,
                "assets": 1000,
                "equity": 500,
                "debt": 100,
                "cash": 50,
                "operating_cash_flow": 120,
                "capex": 20,
                "price": 10,
                "shares": 50,
                "ebitda": 150,
                "dividend_per_share": 1,
            },
            **changes,
        }
    )


def test_financial_cutoff_revisions_and_annual_ratios():
    current = report()
    old = report(
        period_start="2023-01-01",
        period_end="2023-12-31",
        published="2024-03-01",
        revision="old",
        values={
            **current.values,
            "revenue": 800,
            "assets": 800,
            "equity": 400,
            "eps": 1,
        },
    )
    amended = report(
        published="2025-04-01",
        revision="amended",
        values={**current.values, "net_income": 150},
    )
    assert financial_analysis([current], date(2025, 3, 1))["reports"] == []
    rows: Any = financial_analysis([current, old, amended], date(2025, 3, 2))["reports"]
    metrics = rows[0]["metrics"]
    assert metrics["revenue_growth_percent"] == 25
    assert metrics["profit_margin_percent"] == 10
    assert metrics["free_cash_flow"] == 100
    assert metrics["roe_percent"] == pytest.approx(100 / 450 * 100)
    assert metrics["roa_percent"] == pytest.approx(100 / 900 * 100)
    assert metrics["pe"] == 5
    assert metrics["pb"] == 1
    assert metrics["ps"] == 0.5
    assert metrics["ev_ebitda"] == pytest.approx(550 / 150)
    assert metrics["peg"] == 0.05
    revised: Any = financial_analysis([old, amended, current], date(2025, 4, 2))[
        "reports"
    ]
    assert revised[0]["revision"] == "amended"
    assert revised[0]["metrics"]["profit_margin_percent"] == 15


def test_missing_and_quarterly_inputs_are_unavailable():
    quarter = report(
        period_start="2024-10-01",
        basis="quarterly",
        values={"net_income": 5, "revenue": 0, "equity": -1},
    )
    rows: Any = financial_analysis([quarter], date(2025, 4, 1))["reports"]
    assert all(value is None for value in rows[0]["metrics"].values())
    with pytest.raises(ValidationError):
        report(values={"price": 10}, price_date=None)
    with pytest.raises(ValidationError):
        ResearchImport.model_validate(
            {
                "kind": "financial",
                "reports": [
                    report().model_dump(mode="json"),
                    report(currency="USD").model_dump(mode="json"),
                ],
            }
        )


def test_macro_observation_date_is_not_publication_date():
    macro = MacroSeries.model_validate(
        {
            "subject": "BNM_TEST",
            "name": "Test",
            "unit": "%",
            "frequency": "Monthly",
            "source_url": "https://www.bnm.gov.my/",
            "observations": [
                {
                    "date": "2024-01-01",
                    "published": "2024-02-01",
                    "value": 3,
                    "revision": "a",
                },
                {
                    "date": "2024-01-01",
                    "published": "2024-03-01",
                    "value": 4,
                    "revision": "b",
                },
            ],
        }
    )
    assert macro_analysis(macro, date(2024, 2, 1))["observations"] == []
    february: Any = macro_analysis(macro, date(2024, 2, 2))
    assert february["observations"][0]["value"] == 3
    march: Any = macro_analysis(macro, date(2024, 3, 2))
    assert march["observations"][0]["value"] == 4


def test_sec_preserves_accession_duration_and_unit():
    def fact(start=None, end="2024-12-31", value=100, accn="0001-24-01"):
        return {
            "start": start,
            "end": end,
            "val": value,
            "accn": accn,
            "form": "10-K",
            "filed": "2025-02-01",
        }

    payload = {
        "cik": 1,
        "entityName": "Test",
        "facts": {
            "us-gaap": {
                "Revenues": {
                    "units": {
                        "USD": [fact("2024-01-01")],
                        "EUR": [fact("2024-01-01", value=999)],
                    }
                },
                "NetIncomeLoss": {
                    "units": {
                        "USD": [
                            fact("2024-01-01", value=10),
                            fact("2024-10-01", value=888),
                        ]
                    }
                },
                "Assets": {
                    "units": {"USD": [fact(value=200), fact(value=999, accn="wrong")]}
                },
            }
        },
    }
    reports, _ = parse_sec(payload, "1", date(2025, 2, 2))
    assert len(reports) == 1
    assert reports[0].values["revenue"] == 100
    assert reports[0].values["net_income"] == 10
    assert reports[0].values["assets"] == 200
    assert reports[0].values["debt"] is None
    assert parse_sec(payload, "1", date(2025, 2, 1))[0] == []


def test_fred_uses_exact_vintage_and_keeps_missing_values(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
):
    settings.fred_enabled = True
    settings.fred_api_key = SecretStr("test-only-key")
    original_client = httpx.AsyncClient
    seen = []

    def respond(request: httpx.Request):
        seen.append(request)
        if request.url.path.endswith("/observations"):
            return httpx.Response(
                200,
                json={
                    "count": 2,
                    "observations": [
                        {
                            "date": "2020-01-01",
                            "value": ".",
                            "realtime_start": "2024-01-01",
                        },
                        {
                            "date": "2020-02-01",
                            "value": "1.25",
                            "realtime_start": "2024-01-01",
                        },
                    ],
                },
            )
        return httpx.Response(
            200,
            json={
                "seriess": [
                    {
                        "id": "GDP",
                        "title": "GDP",
                        "units": "Billions",
                        "frequency": "Quarterly",
                    },
                ]
            },
        )

    monkeypatch.setattr(
        "app.modules.research.providers.httpx.AsyncClient",
        lambda **kwargs: original_client(
            transport=httpx.MockTransport(respond), **kwargs
        ),
    )
    query = FredRequest.model_validate(
        {
            "series_id": "GDP",
            "start": "2020-01-01",
            "end": "2023-01-01",
            "as_of": "2024-01-01",
        }
    )
    result = asyncio.run(fred_observations(settings, query))
    assert result["observations"][0]["value"] is None
    assert result["observations"][1]["value"] == 1.25
    assert all(
        r.url.params["realtime_start"] == r.url.params["realtime_end"] == "2024-01-01"
        for r in seen
    )
    assert "test-only-key" not in str(result)


def test_research_api_disabled_and_import_validation(client: TestClient):
    assert client.get("/api/v1/research/catalog").status_code == 200
    response = client.post(
        "/api/v1/research/sec", json={"cik": "1", "as_of": "2024-01-01"}
    )
    assert response.json()["error"]["code"] == "provider_disabled"
    response = client.post(
        "/api/v1/research/fred",
        json={
            "series_id": "GDP",
            "start": "2020-01-01",
            "end": "2021-01-01",
            "as_of": "2024-01-01",
        },
    )
    assert response.json()["error"]["code"] == "provider_disabled"
    assert (
        client.post("/api/v1/research/imports", json={"kind": "financial"}).status_code
        == 422
    )
    assert (
        client.get("/api/v1/research/snapshots").json()["error"]["code"]
        == "database_configuration_required"
    )
