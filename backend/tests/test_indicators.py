from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from app.engine.ema_intelligence import calculate_ema_intelligence
from app.engine.indicators import calculate
from app.providers.base import Candle, PriceBasis, Timeframe


def candles(values: list[int]) -> list[Candle]:
    return [
        Candle(
            instrument_id="1",
            provider_id="yfinance",
            timeframe=Timeframe.D1,
            price_basis=PriceBasis.SPLIT_ADJUSTED,
            open_time=datetime(2020, 1, 1, tzinfo=UTC) + timedelta(days=index),
            open=Decimal(value),
            high=Decimal(value + 1),
            low=Decimal(value - 1),
            close=Decimal(value),
            volume=None,
            is_closed=True,
        )
        for index, value in enumerate(values)
    ]


def test_seed_warmup_and_linear_macd():
    result = calculate(candles(list(range(1, 46))), 3)
    assert result["sma"][:4] == [None, None, 2, 3]
    assert result["ema"][:4] == [None, None, 2, 3]
    assert result["rsi"][:4] == [None, None, None, 100]
    assert result["atr"][:4] == [None, None, 2, 2]
    assert result["macd"][25] == pytest.approx(7)
    assert result["macd_signal"][32] is None
    assert result["macd_signal"][33] == pytest.approx(7)
    assert result["macd_histogram"][33] == pytest.approx(0)


def test_wilder_gap_flat_and_no_future_leak():
    assert calculate(candles([5] * 10), 3)["rsi"][3:] == [50] * 7
    prices = [1, 2, 3, 4, 5, 10]
    assert calculate(candles(prices), 3)["atr"][-1] == pytest.approx(10 / 3)
    prefix = calculate(candles(prices), 3)
    extended = calculate(candles(prices + [100, 2, 80]), 3)
    for key in prefix:
        assert extended[key][: len(prices)] == prefix[key]


def test_series_validation_and_empty():
    assert calculate([], 20)["ema"] == []
    mixed = candles([1, 2, 3])
    mixed[1] = mixed[1].model_copy(update={"provider_id": "other"})
    with pytest.raises(ValueError, match="Mixed"):
        calculate(mixed, 3)
    with pytest.raises(ValueError, match="Period"):
        calculate([], 1)


def test_bollinger_population_deviation_warmup_and_flat_prices():
    result = calculate(candles([1, 2, 3, 4]), 3)
    deviation = (2 / 3) ** 0.5
    assert result["bb_basis"] == [None, None, 2, 3]
    assert result["bb_upper"][:2] == [None, None]
    assert result["bb_upper"][2] == pytest.approx(2 + 2 * deviation)
    assert result["bb_lower"][3] == pytest.approx(3 - 2 * deviation)
    flat = calculate(candles([5] * 20), 20)
    assert flat["bb_basis"][-1] == flat["bb_upper"][-1] == flat["bb_lower"][-1] == 5


@pytest.mark.parametrize(
    ("prices", "expected"),
    [
        (list(range(1, 206)), "bullish"),
        (list(range(205, 0, -1)), "bearish"),
        ([100] * 205, "mixed"),
    ],
)
def test_ema_intelligence_alignment_warmup_and_prefix(prices, expected):
    closes = [float(price) for price in prices]
    result = calculate_ema_intelligence(closes, calculate(candles(prices)))
    assert result[198]["alignment"] is None
    assert result[198]["spread_percent"] is None
    assert result[199]["alignment"] == expected
    assert result[199]["slopes"]["200"] is None
    assert result[200]["slopes"]["200"] == pytest.approx(prices[1] - prices[0])
    longer = prices + [250, 45]
    assert (
        calculate_ema_intelligence(
            [float(price) for price in longer], calculate(candles(longer))
        )[: len(prices)]
        == result
    )


def test_ema_intelligence_crosses_after_equality_and_ignores_warmup():
    prices = [100] * 200 + [130, 50]
    result = calculate_ema_intelligence(
        [float(price) for price in prices], calculate(candles(prices))
    )
    assert all(
        not point["crossed_above"] and not point["crossed_below"]
        for point in result[:200]
    )
    assert result[200]["crossed_above"] == [10, 20, 50, 100, 200]
    assert result[201]["crossed_below"] == [10, 20, 50, 100, 200]
    assert result[200]["close_to_ema20_percent"] == pytest.approx(26.3888888889)


def test_normalized_slope_and_signed_pair_distance():
    closes = [float(value) for value in range(100, 126)]
    values = calculate(candles([int(close) for close in closes]))
    result = calculate_ema_intelligence(closes, values, 5)
    assert result[23]["slopes_percent"]["20"] is None
    assert result[24]["slopes_percent"]["20"] == pytest.approx(5 / 109.5 * 100)
    assert result[-1]["distance_price"] == pytest.approx(7.5)
    assert result[-1]["distance_percent"] == pytest.approx(7.5 / 125 * 100)
    reversed_pair = calculate_ema_intelligence(closes, values, 5, (20, 5))
    assert reversed_pair[-1]["distance_price"] == pytest.approx(-7.5)
    assert (
        calculate_ema_intelligence([*closes[:-1], 0], values)[-1]["distance_percent"]
        is None
    )
