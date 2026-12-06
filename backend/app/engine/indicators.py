"""Indicator engine v1.0.

Inputs are ordered, closed, single-source candles of one price basis. Calculations
advance per observed bar. Missing sessions are not filled. Outputs remain null
during warm-up. EMA starts with an SMA seed after N observations. RSI uses Wilder
averages seeded by N close-to-close changes; flat RSI is 50, gain-only RSI is 100.
ATR uses Wilder averages of true ranges, seeded by N bars (first TR=high-low).
MACD is EMA(fast)-EMA(slow); its signal uses the same SMA-seeded EMA definition
over valid MACD values. No future observations enter any output.
Bollinger Bands use the period-length close SMA and population standard deviation,
with upper/lower = basis +/- 2 standard deviations; warm-up remains null.
"""

from math import isfinite, sqrt

from app.providers.base import Candle


def ema(values: list[float], period: int) -> list[float | None]:
    if not 2 <= period <= 500:
        raise ValueError("Period must be between 2 and 500")
    output: list[float | None] = [None] * len(values)
    if len(values) < period:
        return output
    value = sum(values[:period]) / period
    output[period - 1] = value
    alpha = 2 / (period + 1)
    for index in range(period, len(values)):
        value += alpha * (values[index] - value)
        output[index] = value
    return output


def validate_closed_series(candles: list[Candle]) -> None:
    if candles:
        identity = (
            candles[0].instrument_id,
            candles[0].provider_id,
            candles[0].timeframe,
            candles[0].price_basis,
        )
        previous = None
        for candle in candles:
            if (
                candle.instrument_id,
                candle.provider_id,
                candle.timeframe,
                candle.price_basis,
            ) != identity:
                raise ValueError("Mixed candle series")
            if not candle.is_closed or (
                previous is not None and candle.open_time <= previous
            ):
                raise ValueError("Expected ordered closed candles")
            previous = candle.open_time


def calculate(
    candles: list[Candle],
    period: int = 20,
    fast_period: int = 12,
    slow_period: int = 26,
    signal_period: int = 9,
) -> dict[str, list[float | None]]:
    if not 2 <= period <= 500:
        raise ValueError("Period must be between 2 and 500")
    if not 2 <= fast_period < slow_period <= 500 or not 2 <= signal_period <= 500:
        raise ValueError("Invalid MACD periods")
    validate_closed_series(candles)
    closes = [float(c.close) for c in candles]
    highs = [float(c.high) for c in candles]
    lows = [float(c.low) for c in candles]
    if not all(isfinite(value) for value in closes + highs + lows):
        raise ValueError("Prices exceed supported numeric range")
    count = len(candles)
    sma: list[float | None] = [None] * count
    for index in range(period - 1, count):
        sma[index] = sum(closes[index - period + 1 : index + 1]) / period
    rsi: list[float | None] = [None] * count
    if count > period:
        changes = [closes[i] - closes[i - 1] for i in range(1, count)]
        gain = sum(max(value, 0) for value in changes[:period]) / period
        loss = sum(max(-value, 0) for value in changes[:period]) / period
        for index in range(period, count):
            if index > period:
                gain = (gain * (period - 1) + max(changes[index - 1], 0)) / period
                loss = (loss * (period - 1) + max(-changes[index - 1], 0)) / period
            rsi[index] = (
                50
                if gain == loss == 0
                else 100
                if loss == 0
                else 100 - 100 / (1 + gain / loss)
            )
    tr = [
        max(
            highs[i] - lows[i],
            abs(highs[i] - closes[i - 1]),
            abs(lows[i] - closes[i - 1]),
        )
        if i
        else highs[i] - lows[i]
        for i in range(count)
    ]
    atr: list[float | None] = [None] * count
    if count >= period:
        value = sum(tr[:period]) / period
        atr[period - 1] = value
        for index in range(period, count):
            value = (value * (period - 1) + tr[index]) / period
            atr[index] = value
    fast, slow = ema(closes, fast_period), ema(closes, slow_period)
    macd = [
        a - b if a is not None and b is not None else None
        for a, b in zip(fast, slow, strict=True)
    ]
    signal = [None] * min(slow_period - 1, count) + ema(
        [v for v in macd if v is not None], signal_period
    )
    histogram = [
        a - b if a is not None and b is not None else None
        for a, b in zip(macd, signal, strict=True)
    ]
    bb_upper: list[float | None] = [None] * count
    bb_lower: list[float | None] = [None] * count
    for index in range(period - 1, count):
        basis = sma[index]
        assert basis is not None
        deviation = sqrt(
            sum(
                (value - basis) ** 2 for value in closes[index - period + 1 : index + 1]
            )
            / period
        )
        bb_upper[index] = basis + 2 * deviation
        bb_lower[index] = basis - 2 * deviation
    result = {
        "bb_basis": sma,
        "bb_upper": bb_upper,
        "bb_lower": bb_lower,
        "sma": sma,
        "ema": ema(closes, period),
        "rsi": rsi,
        "atr": atr,
        "macd": macd,
        "macd_signal": signal,
        "macd_histogram": histogram,
    }
    for value in (5, 10, 20, 50, 100, 200):
        result[f"ema_{value}"] = ema(closes, value)
    if any(
        value is not None and not isfinite(value)
        for values in result.values()
        for value in values
    ):
        raise ValueError("Indicator result exceeds supported numeric range")
    return result
