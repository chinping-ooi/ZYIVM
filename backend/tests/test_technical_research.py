from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app.engine.ema_flip import FlipRules, calculate_flip, summarize_flip_outcomes
from app.engine.ema_intelligence import (
    align_higher_timeframe,
    calculate_ema_intelligence,
)
from app.engine.indicators import calculate
from app.engine.market_regime import classify_regimes
from app.engine.market_structure import SwingEvent
from app.engine.patterns import detect_patterns
from app.engine.structure_analysis import Pivot, analyze_structure
from app.providers.base import Candle, PriceBasis, Timeframe


def history(prices: list[int]) -> list[Candle]:
    return [
        Candle(
            instrument_id="1",
            provider_id="test",
            timeframe=Timeframe.D1,
            price_basis=PriceBasis.RAW,
            open_time=datetime(2020, 1, 1, tzinfo=UTC) + timedelta(days=index),
            open=Decimal(price),
            high=Decimal(price + 2),
            low=Decimal(price - 2),
            close=Decimal(price),
            is_closed=True,
        )
        for index, price in enumerate(prices)
    ]


def test_flip_confirms_both_directions_and_reports_outcomes_only_when_due():
    for prices, direction in [
        ([100] * 200 + [130, 128], "up"),
        ([100] * 200 + [70, 65], "down"),
    ]:
        values = calculate(history(prices))
        closes = [float(price) for price in prices]
        ema = calculate_ema_intelligence(closes, values)
        rules = FlipRules(strict_order=True, outcome_bars=1, outcome_target=2)
        points = calculate_flip(closes, ema, values, rules)
        assert points[199]["state"] == "idle"
        assert points[200]["state"] == "confirmed"
        assert points[200]["direction"] == direction
        assert points[200]["crossed"] == [10, 20, 50, 100, 200]
        assert points[200]["outcomes"] == []
        assert points[201]["outcomes"] == [direction == "down"]
        assert calculate_flip(closes[:-1], ema[:-1], values, rules) == points[:-1]


def test_flip_counts_exact_directional_target_despite_float_rounding():
    prices = [100] * 200 + [80, 78]
    values = calculate(history(prices))
    closes = [*map(float, prices[:-1]), 78.4]
    ema = calculate_ema_intelligence(closes, values)
    rules = FlipRules(outcome_bars=1, outcome_target=2)
    assert calculate_flip(closes, ema, values, rules)[-1]["outcomes"] == [True]
    closes[-1] = 78.4001
    assert calculate_flip(closes, ema, values, rules)[-1]["outcomes"] == [False]


def test_flip_rejects_wrong_order_recross_and_expired_sequence():
    prices = [100.0] * 203
    values = calculate(history([100] * 203))
    ema = calculate_ema_intelligence(prices, values)
    ema[200]["crossed_above"] = [20]
    ema[201]["crossed_below"] = [20]
    assert (
        calculate_flip(prices, ema, values, FlipRules(strict_order=True))[200]["state"]
        == "failed"
    )
    assert calculate_flip(prices, ema, values, FlipRules())[201]["state"] == "failed"
    ema[201]["crossed_below"] = []
    assert (
        calculate_flip(prices, ema, values, FlipRules(maximum_bars=2))[202]["state"]
        == "expired"
    )


def test_flip_can_confirm_at_bar_30_but_rearms_only_after_expiry():
    prices = [100.0] * 232
    values = calculate(history([100] * len(prices)))
    ema = calculate_ema_intelligence(prices, values)
    ema[200]["crossed_above"] = [10]
    ema[229]["crossed_above"] = [20, 50, 100, 200]
    values["ema_5"][229] = 101
    points = calculate_flip(prices, ema, values, FlipRules())
    assert points[229]["age"] == 30
    assert points[229]["state"] == "confirmed"

    ema[229]["crossed_above"] = []
    ema[230]["crossed_above"] = [20, 50, 100, 200]
    ema[231]["crossed_above"] = [10]
    points = calculate_flip(prices, ema, values, FlipRules())
    assert points[230]["state"] == "expired"
    assert points[231]["state"] == "started"
    assert points[231]["crossed"] == [10]


def test_flip_statistics_exclude_unavailable_and_out_of_range_confirmations():
    rules = FlipRules(outcome_bars=1)
    for confirmation, horizon, unavailable, successful in [
        (0, 1, 1, 0),
        (80, 0, 1, 0),
        (80, 77, 0, 1),
        (80, 79, 0, 0),
    ]:
        closes = [100.0] * 200 + [float(confirmation), float(horizon)]
        values = calculate(history([int(close) for close in closes]))
        ema = calculate_ema_intelligence(closes, values)
        points = calculate_flip(closes, ema, values, rules)
        summary = summarize_flip_outcomes(points, 200, 1)
        assert summary == {
            "confirmed": 1,
            "evaluated": 1 - unavailable,
            "pending": 0,
            "unavailable": unavailable,
            "successful": successful,
            "success_rate_percent": None if unavailable else successful * 100,
        }
        assert summarize_flip_outcomes(points, 201, 1)["confirmed"] == 0
        partial = summarize_flip_outcomes(points[:-1], 200, 1)
        assert partial["pending"] == int(confirmation > 0)
        assert partial["unavailable"] == int(confirmation <= 0)


def test_indicators_api_uses_confirmation_cohort(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    candles = history([100] * 200 + [80, 77])

    def stored_bars(_db, _instrument, start, end, *_filters):
        return [bar for bar in candles if start <= bar.open_time < end]

    monkeypatch.setattr("app.modules.market.routes.read_daily", stored_bars)
    endpoint = "/api/v1/market/instruments/1/indicators"
    params = {
        "start": candles[200].open_time.isoformat(),
        "end": candles[201].open_time.isoformat(),
        "flip_outcome_bars": "1",
        "ema_slope_lookback": "2",
        "ema_distance_first": "20",
        "ema_distance_second": "5",
    }
    pending = client.get(endpoint, params=params)
    assert pending.status_code == 200
    assert pending.json()["flip_statistics"]["pending"] == 1
    params["end"] = (candles[-1].open_time + timedelta(days=1)).isoformat()
    evaluated = client.get(endpoint, params=params)
    assert evaluated.status_code == 200
    data = evaluated.json()
    assert data["flip_statistics"]["success_rate_percent"] == 100
    assert data["points"][0]["ema_intelligence"]["slope_lookback"] == 2
    assert data["points"][0]["ema_intelligence"]["distance_percent"] > 0
    params["start"] = candles[201].open_time.isoformat()
    excluded = client.get(endpoint, params=params)
    assert excluded.status_code == 200
    assert excluded.json()["flip_statistics"]["evaluated"] == 0
    assert excluded.json()["flip_statistics"]["success_rate_percent"] is None
    params["ema_distance_second"] = "20"
    assert client.get(endpoint, params=params).status_code == 422


def test_levels_activate_after_confirmation_and_break_reclaim_and_reverse():
    candles = history([100, 100, 100, 100, 100, 108, 109, 104, 94])
    swings: list[list[SwingEvent]] = [[] for _ in candles]
    swings[4] = [
        {
            "side": "high",
            "label": "H",
            "price": "106",
            "pivot_open_time": candles[2].open_time,
        },
        {
            "side": "low",
            "label": "L",
            "price": "96",
            "pivot_open_time": candles[2].open_time,
        },
    ]
    points, _ = analyze_structure(candles, swings)
    assert points[4]["resistance"] is None
    assert points[5]["resistance"] == 106
    assert points[5]["events"] == ["breakout_up", "bos_up"]
    assert points[6]["events"] == []
    assert points[7]["events"] == ["false_breakout_up"]
    assert points[8]["events"] == ["breakout_down", "choch_down"]
    assert analyze_structure(candles[:-1], swings[:-1])[0] == points[:-1]


def test_new_break_does_not_discard_prior_reclaim_window():
    candles = history([102, 110, 102, 105, 112, 113, 108, 104])
    swings: list[list[SwingEvent]] = [[] for _ in candles]
    for confirmed_at, pivot_index, price in ((3, 1, "110"), (4, 3, "105")):
        swings[confirmed_at] = [
            {
                "side": "high",
                "label": "H",
                "price": price,
                "pivot_open_time": candles[pivot_index].open_time,
            }
        ]
    points, _ = analyze_structure(candles, swings)
    assert [point["events"] for point in points[4:]] == [
        ["breakout_up", "bos_up"],
        ["breakout_up", "bos_up"],
        ["false_breakout_up"],
        ["false_breakout_up"],
    ]
    assert analyze_structure(candles[:-1], swings[:-1])[0] == points[:-1]


def test_double_top_and_divergence_wait_for_pivot_and_neckline():
    candles = history([100, 100, 110, 100, 100, 95, 100, 100, 111, 100, 100, 94])
    confirmations: list[list[Pivot]] = [[] for _ in candles]
    confirmations[4] = [Pivot(2, "high", 110)]
    confirmations[7] = [Pivot(5, "low", 95)]
    confirmations[10] = [Pivot(8, "high", 111)]
    oscillator: list[float | None] = [None] * len(candles)
    oscillator[2], oscillator[8] = 70, 65
    inputs = {"rsi": oscillator, "macd": oscillator}
    events = detect_patterns(candles, confirmations, inputs)
    assert "bearish_rsi_divergence" not in events[8]
    assert "bearish_rsi_divergence" in events[10]
    assert "bearish_macd_divergence" in events[10]
    assert "double_top" not in events[10]
    assert "double_top" in events[11]
    assert detect_patterns(candles[:-1], confirmations[:-1], inputs) == events[:-1]


def test_regime_axes_can_coexist_and_wait_for_warmup():
    candles = history([100] * 220)
    values = calculate(candles)
    closes = [float(bar.close) for bar in candles]
    ema = calculate_ema_intelligence(closes, values)
    flip = calculate_flip(closes, ema, values, FlipRules())
    structure = analyze_structure(candles, [[] for _ in candles])[0]
    atr = [*values["atr"][:-1], 10.0]
    regimes = classify_regimes(closes, atr, ema, flip, structure)
    assert regimes[0] == ["trend_strength_unavailable", "volatility_unavailable"]
    assert regimes[-1] == [
        "mixed_alignment",
        "weak_trend_strength",
        "high_volatility",
        "compression",
    ]
    assert regimes[-2] == [
        "mixed_alignment",
        "weak_trend_strength",
        "normal_volatility",
        "compression",
    ]


def test_regime_strength_boundaries_and_zero_volatility_baseline():
    candles = history([100] * 24)
    values = calculate(candles)
    closes = [100.0] * 24
    ema = calculate_ema_intelligence(closes, values)
    for point, slope in zip(ema[-4:], [-0.49, -0.5, 1.0, None], strict=True):
        point["slopes_percent"]["20"] = slope
    flip = calculate_flip(closes, ema, values, FlipRules())
    structure = analyze_structure(candles, [[] for _ in candles])[0]
    atr: list[float | None] = [0.0 for _ in candles]
    atr[-1] = 3.0
    regimes = classify_regimes(closes, atr, ema, flip, structure)
    assert regimes[-4:] == [
        ["weak_trend_strength", "volatility_unavailable"],
        ["moderate_trend_strength", "volatility_unavailable"],
        ["strong_trend_strength", "volatility_unavailable"],
        ["trend_strength_unavailable", "volatility_unavailable"],
    ]


def test_higher_alignment_waits_for_the_successor_bar():
    times = [bar.open_time for bar in history([100, 100, 100, 100, 100])]
    higher_times = [times[0], times[2], times[4]]
    values = {
        time: value
        for time, value in zip(higher_times, ("bullish", "bearish", None), strict=True)
    }
    assert align_higher_timeframe(times, higher_times, values) == [
        None,
        None,
        "bullish",
        "bullish",
        "bearish",
    ]


def test_flag_and_triangle_wait_for_the_breakout_close():
    prices = [100, 102, 104, 107, 110, 108, 107, 106, 105, 104, 111]
    candles = history(prices)
    inputs: dict[str, list[float | None]] = {
        "rsi": [None] * len(candles),
        "macd": [None] * len(candles),
    }
    events = detect_patterns(candles, [[] for _ in candles], inputs)
    assert all("bull_flag" not in event for event in events[:-1])
    assert "bull_flag" in events[-1]

    candles = history([100, 100, 100, 100, 100, 100, 100, 108, 109])
    confirmations: list[list[Pivot]] = [[] for _ in candles]
    confirmations[2] = [Pivot(0, "high", 112)]
    confirmations[3] = [Pivot(1, "low", 90)]
    confirmations[4] = [Pivot(2, "high", 109)]
    confirmations[5] = [Pivot(3, "low", 93)]
    events = detect_patterns(candles, confirmations, inputs)
    assert "triangle_up" not in events[6]
    assert "triangle_up" in events[7]
    assert "triangle_up" not in events[8]
