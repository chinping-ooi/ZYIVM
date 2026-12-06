"""Event detectors specified in PATTERN_RECOGNITION.md and DIVERGENCE.md."""

from collections import deque
from dataclasses import dataclass

from app.engine.structure_analysis import Pivot, project
from app.providers.base import Candle


@dataclass(frozen=True)
class Reversal:
    name: str
    direction: int
    first: Pivot
    last: Pivot
    expires: int


def _reversal(pivots: list[Pivot], index: int) -> Reversal | None:
    for count, tolerance in ((5, 0.02), (3, 0.01)):
        if len(pivots) < count:
            continue
        group = pivots[-count:]
        if any(a.side == b.side for a, b in zip(group[:-1], group[1:], strict=True)):
            continue
        first, last = group[0], group[-1]
        if first.price == 0 or abs(last.price - first.price) > tolerance * abs(
            first.price
        ):
            continue
        sign = -1 if last.side == "high" else 1
        if count == 3:
            name = "double_top" if sign == -1 else "double_bottom"
        else:
            if (
                max(
                    sign * (group[2].price - shoulder.price)
                    for shoulder in (first, last)
                )
                >= 0
            ):
                continue
            name = "head_and_shoulders" if sign == -1 else "inverse_head_and_shoulders"
        return Reversal(name, sign, group[1], group[-2], index + 30)
    return None


def _candle_patterns(candles: list[Candle], index: int) -> list[str]:
    bar = candles[index]
    body = abs(bar.close - bar.open)
    span = bar.high - bar.low
    if not span:
        return []
    result = []
    if body * 10 <= span:
        result.append("doji")
    lower = min(bar.open, bar.close) - bar.low
    upper = bar.high - max(bar.open, bar.close)
    if body and max(lower, upper) >= 2 * body and min(lower, upper) * 4 <= span:
        result.append("lower_pin_bar" if lower > upper else "upper_pin_bar")
        if (
            lower > upper
            and index >= 3
            and candles[index - 1].close < candles[index - 3].close
        ):
            result.append("hammer")
    if index:
        prior = candles[index - 1]
        if (
            bar.close > bar.open
            and prior.open > prior.close
            and bar.open <= prior.close
            and bar.close >= prior.open
        ):
            result.append("bullish_engulfing")
        if (
            bar.close < bar.open
            and prior.close > prior.open
            and bar.open >= prior.close
            and bar.close <= prior.open
        ):
            result.append("bearish_engulfing")
    return result


def _flag(candles: list[Candle], index: int) -> str | None:
    if index < 10:
        return None
    impulse = candles[index - 10 : index - 5]
    pause = candles[index - 5 : index]
    baseline = float(impulse[0].close)
    if baseline <= 0:
        return None
    change = float(impulse[-1].close) / baseline - 1
    high, low = max(c.high for c in impulse), min(c.low for c in impulse)
    cap, floor = max(c.high for c in pause), min(c.low for c in pause)
    if not (low <= floor <= cap <= high and cap - floor < high - low):
        return None
    slope = pause[-1].close - pause[0].close
    close = candles[index].close
    if change >= 0.03 and slope < 0 and close > cap:
        return "bull_flag"
    if change <= -0.03 and slope > 0 and close < floor:
        return "bear_flag"
    return None


def detect_patterns(
    candles: list[Candle],
    confirmed: list[list[Pivot]],
    indicators: dict[str, list[float | None]],
) -> list[list[str]]:
    results: list[list[str]] = []
    sides: dict[str, deque[Pivot]] = {"high": deque(maxlen=2), "low": deque(maxlen=2)}
    alternating: list[Pivot] = []
    reversals: list[Reversal] = []
    completed_envelope: tuple[int, ...] | None = None
    for index, (bar, pivots) in enumerate(zip(candles, confirmed, strict=True)):
        events = _candle_patterns(candles, index)
        if flag := _flag(candles, index):
            events.append(flag)
        close = float(bar.close)
        if len(sides["high"]) == len(sides["low"]) == 2:
            h1, h2 = sides["high"]
            l1, l2 = sides["low"]
            key = (h1.index, h2.index, l1.index, l2.index)
            top, bottom = project(h1, h2, index), project(l1, l2, index)
            prior_top, prior_bottom = (
                project(h1, h2, index - 1),
                project(l1, l2, index - 1),
            )
            prior_close = float(candles[index - 1].close)
            product = (h2.price - h1.price) * (l2.price - l1.price)
            if (
                key != completed_envelope
                and 0 < top - bottom < prior_top - prior_bottom
                and prior_bottom <= prior_close <= prior_top
            ):
                kind = "wedge" if product > 0 else "triangle"
                if close > top or close < bottom:
                    events.append(kind + ("_up" if close > top else "_down"))
                    completed_envelope = key

        for pivot in pivots:
            same_side = sides[pivot.side]
            if same_side:
                previous = same_side[-1]
                sign = -1 if pivot.side == "high" else 1
                for metric in ("rsi", "macd"):
                    old = indicators[metric][previous.index]
                    new = indicators[metric][pivot.index]
                    if (
                        old is not None
                        and new is not None
                        and sign * (pivot.price - previous.price)
                        < 0
                        < sign * (new - old)
                    ):
                        label = "bullish" if sign == 1 else "bearish"
                        events.append(f"{label}_{metric}_divergence")
            same_side.append(pivot)
            if alternating and alternating[-1].side == pivot.side:
                if alternating[-1].price == pivot.price:
                    continue
                alternating[-1] = pivot
            else:
                alternating = [*alternating[-4:], pivot]
            if candidate := _reversal(alternating, index):
                reversals.append(candidate)
        active = []
        for setup in reversals:
            if index > setup.expires:
                continue
            neckline = (
                setup.first.price
                if setup.first == setup.last
                else project(setup.first, setup.last, index)
            )
            if setup.direction * (close - neckline) > 0:
                events.append(setup.name)
            else:
                active.append(setup)
        reversals = active
        results.append(list(dict.fromkeys(events)))
    return results
