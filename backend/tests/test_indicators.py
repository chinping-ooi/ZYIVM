from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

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
