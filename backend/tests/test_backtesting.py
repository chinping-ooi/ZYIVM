from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Any, cast

import pytest
from fastapi.testclient import TestClient

from app.modules.backtesting.engine import run_backtest
from app.modules.backtesting.schemas import BacktestRequest, Strategy
from app.providers.base import Candle, PriceBasis, Timeframe


def bar(
    i: int, op: int, high: int, low: int, close: int, closed: bool = True
) -> Candle:
    return Candle(
        instrument_id="1",
        provider_id="test",
        timeframe=Timeframe.D1,
        price_basis=PriceBasis.RAW,
        open_time=datetime(2020, 1, 1, tzinfo=UTC) + timedelta(days=i),
        open=Decimal(op),
        high=Decimal(high),
        low=Decimal(low),
        close=Decimal(close),
        is_closed=closed,
    )


def request(*, strategy: Strategy | None = None, **changes) -> BacktestRequest:
    return BacktestRequest.model_validate(
        {
            "instrument_id": 1,
            "provider_id": "test",
            "timeframe": "1D",
            "price_basis": "raw",
            "start": "2020-01-01",
            "end": "2020-02-28",
            "capital": 1000,
            "commission_bps": 10,
            "spread_bps": 12,
            "slippage_bps": 4,
            "strategy": strategy
            or Strategy(
                fast=2, slow=3, stop_percent=5, target_percent=5, target="fixed"
            ),
            **changes,
        }
    )


def setup() -> list[Candle]:
    return [bar(i, 100, 101, 99, 100) for i in range(3)] + [bar(3, 100, 110, 99, 109)]


def test_confirm_close_next_open_apply_costs_and_stop_first():
    candles = [*setup(), bar(4, 120, 132, 110, 122), bar(5, 125, 126, 122, 124)]
    config = request()
    result = cast(dict[str, Any], run_backtest(candles, config))
    (trade,) = result["trades"]
    assert trade["signal_time"] == candles[3].open_time.isoformat()
    assert trade["entry_time"] == candles[4].open_time.isoformat()
    assert trade["reason"] == "stop"
    entry = 120 * 1.001
    quantity = 1000 / (entry * 1.001)
    exit_price = entry * 0.95 * 0.999
    proceeds = exit_price * quantity * 0.999
    assert trade["entry_price"] == pytest.approx(entry)
    assert trade["exit_price"] == pytest.approx(exit_price)
    assert trade["quantity"] == pytest.approx(quantity)
    assert trade["commission"] == pytest.approx((entry + exit_price) * quantity * 0.001)
    assert result["metrics"]["net_profit"] == pytest.approx(proceeds - 1000)
    assert result["metrics"]["max_drawdown_percent"] == pytest.approx(
        (1000 - proceeds) / 10
    )
    assert result["metrics"]["maximum_consecutive_losses"] == 1
    assert result == run_backtest(candles, config)
    revised = [*candles[:-1], bar(5, 125, 126, 122, 125)]
    revised_result = cast(dict[str, Any], run_backtest(revised, config))
    assert revised_result["trades"] == result["trades"]
    assert revised_result["data_fingerprint"] != result["data_fingerprint"]


@pytest.mark.parametrize(
    ("open_price", "exit_reason", "expected_reference"),
    [(95, "stop", 95), (125, "target", 110 * 1.001 * 1.05)],
)
def test_gap_handling_and_risk_position_size(
    open_price, exit_reason, expected_reference
):
    candles = [
        *setup(),
        bar(4, 110, 112, 109, 110),
        bar(5, open_price, open_price + 2, open_price - 2, open_price),
    ]
    config = request(
        strategy=Strategy(
            fast=2,
            slow=3,
            stop_percent=5,
            target_percent=5,
            target="fixed",
            sizing="risk",
        )
    )
    (trade,) = cast(dict[str, Any], run_backtest(candles, config))["trades"]
    entry = 110 * 1.001
    initial_risk = entry * 1.001 - entry * 0.95 * 0.999**2
    assert trade["quantity"] == pytest.approx(10 / initial_risk)
    assert trade["exit_time"] == candles[5].open_time.isoformat()
    assert trade["reason"] == exit_reason
    assert trade["exit_price"] == pytest.approx(expected_reference * 0.999)


def test_holdout_folds_and_no_trade_metrics():
    candles = [bar(i, 100, 101, 99, 100) for i in range(30)]
    result = cast(
        dict[str, Any],
        run_backtest(candles, request(holdout_percent=40, validation_folds=3)),
    )
    assert result["trades"] == []
    assert result["metrics"]["win_rate_percent"] is None
    assert result["metrics"]["sharpe"] is None
    assert result["metrics"]["net_profit"] == 0
    validation = result["validation"]
    assert [segment["name"] for segment in validation] == [
        "In-sample",
        "Holdout 1",
        "Holdout 2",
        "Holdout 3",
    ]
    assert all(
        a["end"] < b["start"]
        for a, b in zip(validation[:-1], validation[1:], strict=True)
    )
    assert validation[-1]["end"] == candles[-1].open_time.isoformat()
    assert all(segment["metrics"]["net_profit"] == 0 for segment in validation)


def test_rejects_insufficient_warmup():
    with pytest.raises(ValueError, match="warm-up"):
        run_backtest(setup(), request())


def test_api_reads_exact_series_and_excludes_unclosed_bar(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    candles = [
        *setup(),
        bar(4, 110, 112, 109, 110),
        bar(5, 160, 170, 150, 165, closed=False),
    ]

    def stored_bars(
        _db, instrument, _start, end, limit, provider, timeframe, price_basis
    ):
        assert end == datetime(2020, 1, 7, tzinfo=UTC)
        assert (instrument, limit, provider, timeframe, price_basis) == (
            1,
            10001,
            "test",
            Timeframe.D1,
            PriceBasis.RAW,
        )
        return candles

    monkeypatch.setattr("app.modules.backtesting.routes.read_daily", stored_bars)
    response = client.post(
        "/api/v1/backtesting/runs",
        json=request(end=date(2020, 1, 6)).model_dump(mode="json"),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["input_bars"] == 5
    assert data["bars"][-1]["time"] == candles[4].open_time.isoformat()
    assert data["trades"][0]["reason"] == "end_of_range"
