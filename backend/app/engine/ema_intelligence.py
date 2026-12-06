"""Closed-bar EMA intelligence, as specified in docs/research/EMA_INTELLIGENCE.md."""

from bisect import bisect_right
from datetime import datetime
from typing import Literal, TypedDict

VERSION = "1.1"
PERIODS = (5, 10, 20, 50, 100, 200)
DEFAULT_SLOPE_LOOKBACK = 5
DEFAULT_DISTANCE_PAIR = (5, 20)


class EmaIntelligence(TypedDict):
    alignment: Literal["bullish", "bearish", "mixed"] | None
    crossed_above: list[int]
    crossed_below: list[int]
    slopes: dict[str, float | None]
    slope_lookback: int
    slopes_percent: dict[str, float | None]
    distance_first: int
    distance_second: int
    distance_price: float | None
    distance_percent: float | None
    spread_percent: float | None
    close_to_ema20_percent: float | None


def calculate_ema_intelligence(
    closes: list[float],
    indicators: dict[str, list[float | None]],
    slope_lookback: int = DEFAULT_SLOPE_LOOKBACK,
    distance_pair: tuple[int, int] = DEFAULT_DISTANCE_PAIR,
) -> list[EmaIntelligence]:
    if not 1 <= slope_lookback <= 500:
        raise ValueError("EMA slope lookback must be between 1 and 500")
    first, second = distance_pair
    if first == second or first not in PERIODS or second not in PERIODS:
        raise ValueError("Select two distinct supported EMA periods")
    first_series, second_series = (
        indicators[f"ema_{first}"],
        indicators[f"ema_{second}"],
    )
    series = [indicators[f"ema_{period}"] for period in PERIODS]
    ema20_series = indicators["ema_20"]
    result: list[EmaIntelligence] = []
    for index, close in enumerate(closes):
        current = [values[index] for values in series]
        previous = [values[index - 1] if index else None for values in series]
        slopes = {
            str(period): now - before
            if now is not None and before is not None
            else None
            for period, now, before in zip(PERIODS, current, previous, strict=True)
        }
        earlier = [
            values[index - slope_lookback] if index >= slope_lookback else None
            for values in series
        ]
        slopes_percent = {
            str(period): (now - before) / before * 100
            if now is not None and before is not None and before > 0
            else None
            for period, now, before in zip(PERIODS, current, earlier, strict=True)
        }
        left, right = first_series[index], second_series[index]
        distance = left - right if left is not None and right is not None else None
        ready = [value for value in current if value is not None]
        alignment: Literal["bullish", "bearish", "mixed"] | None = None
        spread = None
        if len(ready) == len(PERIODS):
            pairs = list(zip(ready[:-1], ready[1:], strict=True))
            if all(left > right for left, right in pairs):
                alignment = "bullish"
            elif all(left < right for left, right in pairs):
                alignment = "bearish"
            else:
                alignment = "mixed"
            if close > 0:
                spread = (max(ready) - min(ready)) / close * 100

        above: list[int] = []
        below: list[int] = []
        fast, prior_fast = current[0], previous[0]
        if fast is not None and prior_fast is not None:
            for period, now, before in zip(
                PERIODS[1:], current[1:], previous[1:], strict=True
            ):
                if now is None or before is None:
                    continue
                if prior_fast <= before and fast > now:
                    above.append(period)
                elif prior_fast >= before and fast < now:
                    below.append(period)

        ema20 = ema20_series[index]
        result.append(
            {
                "alignment": alignment,
                "crossed_above": above,
                "crossed_below": below,
                "slopes": slopes,
                "slope_lookback": slope_lookback,
                "slopes_percent": slopes_percent,
                "distance_first": first,
                "distance_second": second,
                "distance_price": distance,
                "distance_percent": distance / close * 100
                if distance is not None and close > 0
                else None,
                "spread_percent": spread,
                "close_to_ema20_percent": (close - ema20) / ema20 * 100
                if ema20 is not None and ema20 > 0
                else None,
            }
        )
    return result


def align_higher_timeframe(
    base_times: list[datetime],
    higher_times: list[datetime],
    higher_alignment: dict[datetime, str | None],
) -> list[str | None]:
    result = []
    for time in base_times:
        index = bisect_right(higher_times, time) - 2
        result.append(higher_alignment.get(higher_times[index]) if index >= 0 else None)
    return result
