"""Closed-bar EMA intelligence, as specified in docs/research/EMA_INTELLIGENCE.md."""

from typing import Literal, TypedDict

VERSION = "1.0"
PERIODS = (5, 10, 20, 50, 100, 200)


class EmaIntelligence(TypedDict):
    alignment: Literal["bullish", "bearish", "mixed"] | None
    crossed_above: list[int]
    crossed_below: list[int]
    slopes: dict[str, float | None]
    spread_percent: float | None
    close_to_ema20_percent: float | None


def calculate_ema_intelligence(
    closes: list[float], indicators: dict[str, list[float | None]]
) -> list[EmaIntelligence]:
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
                "spread_percent": spread,
                "close_to_ema20_percent": (close - ema20) / ema20 * 100
                if ema20 is not None and ema20 > 0
                else None,
            }
        )
    return result
