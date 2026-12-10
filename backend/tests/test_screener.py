from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.common.errors import AppError
from app.engine.indicators import calculate
from app.modules.research.calculations import financial_analysis
from app.modules.research.schemas import FinancialReport
from app.modules.screener.fundamentals import match_fundamentals
from app.modules.screener.metrics import (
    classify_row,
    market_label,
    sort_rows,
    technical_metrics,
)
from app.modules.screener.schemas import ScreenFilters, ScreenRow
from app.modules.screener.service import run_screen, screen_name
from app.providers.base import Candle, PriceBasis, Timeframe


def series(
    closes: list[float],
    volume: Decimal | None = Decimal("1000"),
    provider: str = "yfinance",
) -> list[Candle]:
    start = datetime(2020, 1, 1, tzinfo=UTC)
    rows = []
    for index, close in enumerate(closes):
        price = Decimal(str(round(close, 4)))
        rows.append(
            Candle(
                instrument_id="1",
                provider_id=provider,
                timeframe=Timeframe.D1,
                price_basis=PriceBasis.SPLIT_ADJUSTED,
                open_time=start + timedelta(days=index),
                open=price,
                high=price + Decimal("1"),
                low=price - Decimal("1"),
                close=price,
                volume=volume,
                is_closed=True,
            )
        )
    return rows


def statement(**changes: Any) -> FinancialReport:
    values = {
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
    }
    values.update(changes.pop("values", {}))
    return FinancialReport.model_validate(
        {
            "subject": "AAPL",
            "market": "US",
            "period_start": "2024-01-01",
            "period_end": "2024-12-31",
            "published": "2025-03-01",
            "basis": "annual",
            "currency": "USD",
            "source_url": "https://www.sec.gov/",
            "revision": "original",
            "price_date": "2025-03-01",
            "values": values,
            **changes,
        }
    )


def snapshot(
    subject: str,
    provider: str = "official_import",
    snapshot_id: int = 1,
    retrieved: datetime | None = None,
    report: FinancialReport | None = None,
) -> dict[str, Any]:
    chosen = report or statement(subject=subject)
    return {
        "id": snapshot_id,
        "subject": subject,
        "provider": provider,
        "retrieved_at": retrieved or datetime(2025, 4, 2, tzinfo=UTC),
        "payload": {"reports": [chosen.model_dump(mode="json")]},
    }


def ready(**changes: Any) -> ScreenRow:
    payload: dict[str, Any] = {
        "instrument_id": "1",
        "symbol": "AAPL",
        "name": "Apple",
        "exchange": "XNAS",
        "asset_class": "stock",
        "currency": "USD",
        "market": "us_stock",
        "provider_id": "yfinance",
        "timeframe": "1D",
        "price_basis": "split_adjusted",
        "candle_count": 40,
        "updated_at": datetime(2024, 1, 2, tzinfo=UTC),
        "as_of": datetime(2024, 1, 1, tzinfo=UTC),
        "close": 100.0,
        "volume": 10.0,
        "rsi": 55.0,
        "volatility_percent": 1.0,
        "trend": "bullish",
        "ema_status": ["price_above_ema20"],
        "missing": [],
        "status": "ready",
        "fundamental_status": "missing",
        "fundamental_provider": None,
        "fundamental_snapshot_id": None,
        "fundamental_period_end": None,
        "fundamental_published": None,
        "fundamental_currency": None,
        "fundamental_metrics": {},
    }
    payload.update(changes)
    return ScreenRow.model_validate(payload)


def test_rsi_and_null_volume_use_the_shared_engine():
    candles = series([100] * 40, volume=None)
    metrics = technical_metrics(candles, 14)
    assert metrics.rsi == calculate(candles, 14)["rsi"][-1] == 50
    assert metrics.volume is None
    assert "volume" in metrics.missing
    assert classify_row(
        ready(volume=None, missing=["volume"]), ScreenFilters(volume_min=0)
    ) == ("incomplete")


def test_rising_series_reports_bullish_alignment_from_ema_intelligence():
    prices = [100 * (1.01**index) for index in range(260)]
    metrics = technical_metrics(series(prices), 20)
    assert metrics.status == "ready"
    assert metrics.trend == "bullish"
    assert "price_above_ema20" in metrics.ema_status
    assert metrics.rsi is not None and metrics.rsi > 70
    assert metrics.volatility_percent is not None and metrics.volatility_percent > 0


def test_filters_exclude_mismatches_and_keep_missing_metrics():
    assert classify_row(ready(), ScreenFilters(trend="bearish")) == "excluded"
    assert classify_row(
        ready(ema_status=[]), ScreenFilters(ema_status="crossed_above")
    ) == ("excluded")
    assert (
        classify_row(
            ready(missing=["ema20"], ema_status=[]),
            ScreenFilters(ema_status="price_above_ema20"),
        )
        == "incomplete"
    )
    assert (
        classify_row(ready(rsi=30), ScreenFilters(rsi_min=40, rsi_max=60)) == "excluded"
    )
    assert classify_row(
        ready(status="history_limit", missing=["history"]), ScreenFilters()
    ) == ("incomplete")
    assert (
        classify_row(
            ready(fundamental_status="matched", fundamental_metrics={"pe": 5}),
            ScreenFilters(pe_max=4),
        )
        == "excluded"
    )
    assert (
        classify_row(
            ready(fundamental_status="matched", fundamental_metrics={"pe": 5}),
            ScreenFilters(pe_min=4, pe_max=6),
        )
        == "match"
    )
    assert classify_row(ready(), ScreenFilters(pe_min=1)) == "incomplete"


def test_sort_keeps_missing_rsi_last_when_descending():
    ordered = sort_rows(
        [
            ready(symbol="LOW", rsi=10),
            ready(symbol="GAP", rsi=None),
            ready(symbol="HIGH", rsi=80),
        ],
        "rsi",
        True,
    )
    assert [row.symbol for row in ordered] == ["HIGH", "LOW", "GAP"]


def test_market_labels_follow_explicit_exchanges_only():
    assert market_label("XNAS", "stock") == "us_stock"
    assert market_label("XKLS", "stock") == "my_stock"
    assert market_label("OANDA", "stock") == "other"
    assert market_label("XNAS", "forex") == "other"


def test_fundamental_match_reuses_financial_analysis_and_refuses_guessed_joins():
    current = statement()
    found = match_fundamentals(
        [snapshot("AAPL", report=current)], "AAPL", date(2025, 3, 2)
    )
    reports = financial_analysis([current], date(2025, 3, 2))["reports"]
    assert isinstance(reports, list)
    expected = reports[0]["metrics"]
    assert isinstance(expected, dict)
    assert found.status == "matched"
    assert found.metrics["pe"] == expected["pe"] == 5
    assert found.metrics["market_cap"] == expected["market_cap"] == 500
    assert (
        match_fundamentals(
            [snapshot("AAPL", report=current)], "AAPL", date(2025, 3, 1)
        ).status
        == "no_annual"
    )
    cik = snapshot("CIK0000320193", provider="sec_edgar", report=current)
    assert match_fundamentals([cik], "AAPL", date(2025, 3, 2)).status == "missing"
    other = snapshot("AAPL", provider="second_source", snapshot_id=2)
    assert match_fundamentals(
        [snapshot("AAPL"), other], "AAPL", date(2025, 3, 2)
    ).status == ("ambiguous")


def test_latest_single_provider_snapshot_is_used():
    early = snapshot(
        "AAPL",
        snapshot_id=1,
        retrieved=datetime(2025, 4, 1, tzinfo=UTC),
        report=statement(values={"price": 10}),
    )
    later = snapshot(
        "AAPL",
        snapshot_id=2,
        retrieved=datetime(2025, 5, 1, tzinfo=UTC),
        report=statement(revision="later", values={"price": 20}),
    )
    found = match_fundamentals([early, later], "AAPL", date(2025, 5, 2))
    assert found.snapshot_id == 2
    assert found.metrics["pe"] == 10


def test_screen_keeps_sources_separate_and_skips_unreadable_history(
    monkeypatch: pytest.MonkeyPatch,
):
    candidates = [
        _candidate("AAPL", "yfinance", "1", 30),
        _candidate("AAPL", "import:vendor", "9", 30),
        _candidate("1155.KL", "yfinance", "3", 30, exchange="XKLS"),
        _candidate("LONG", "yfinance", "4", 10001),
    ]
    reads: list[str] = []

    def fake_read(*args: Any, **kwargs: Any) -> list[Candle]:
        provider = args[5]
        reads.append(provider)
        close = 80 if provider == "yfinance" else 12
        return series([close] * 30, provider=provider)

    monkeypatch.setattr(
        "app.modules.screener.service.list_candidates", lambda *_: candidates
    )
    monkeypatch.setattr(
        "app.modules.screener.service.list_financial_snapshots", lambda *_: []
    )
    monkeypatch.setattr("app.modules.screener.service.read_daily", fake_read)
    result = run_screen(None, ScreenFilters(market="us_stock", price_max=20))  # type: ignore[arg-type]
    assert reads == ["yfinance", "import:vendor"]
    assert [row.symbol for row in result.matched] == ["AAPL"]
    assert result.matched[0].close == 12
    assert result.matched[0].provider_id == "import:vendor"
    assert result.incomplete[0].symbol == "LONG"
    assert result.incomplete[0].status == "history_limit"
    assert result.scope.synced_series == 4
    assert result.scope.evaluated_series == 3
    assert result.scope.excluded_count == 1
    assert {item.name for item in result.omitted_filters} >= {
        "EMA Flip",
        "BOS",
        "CHoCH",
        "SEC CIK to ticker",
    }


def test_statement_price_does_not_replace_the_candle_close(
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(
        "app.modules.screener.service.list_candidates",
        lambda *_: [_candidate("AAPL", "yfinance", "1", 30)],
    )
    monkeypatch.setattr(
        "app.modules.screener.service.list_financial_snapshots",
        lambda *_: [snapshot("AAPL")],
    )
    monkeypatch.setattr(
        "app.modules.screener.service.read_daily",
        lambda *_args, **_kwargs: series([80] * 30),
    )
    result = run_screen(
        None,  # type: ignore[arg-type]
        ScreenFilters(price_max=20, fundamental_as_of=date(2025, 3, 2)),
    )
    assert result.matched == []
    assert result.scope.excluded_count == 1


def _candidate(
    symbol: str,
    provider: str,
    instrument_id: str,
    count: int,
    exchange: str = "XNAS",
) -> dict[str, Any]:
    return {
        "instrument_id": instrument_id,
        "symbol": symbol,
        "name": symbol,
        "asset_class": "stock",
        "exchange": exchange,
        "currency": "USD",
        "provider_id": provider,
        "timeframe": "1D",
        "price_basis": "split_adjusted",
        "candle_count": count,
        "updated_at": datetime(2024, 1, 2, tzinfo=UTC),
    }


def test_screen_requests_reject_unknown_rules_and_start_without_a_database(
    client: TestClient,
):
    assert (
        client.post("/api/v1/screener/run", json={"ema_flip": "up"}).status_code == 422
    )
    assert (
        client.post(
            "/api/v1/screener/run", json={"rsi_min": 80, "rsi_max": 10}
        ).status_code
        == 422
    )
    missing = client.post("/api/v1/screener/run", json={})
    assert missing.status_code == 503
    assert missing.json()["error"]["code"] == "database_configuration_required"
    invalid = client.put(
        "/api/v1/screener/screens",
        json={"name": "!!", "filters": {}},
    )
    assert invalid.status_code == 422
    assert invalid.json()["error"]["code"] == "invalid_screen_name"
    with pytest.raises(AppError):
        screen_name("!!")
