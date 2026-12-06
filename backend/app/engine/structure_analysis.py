"""Market Structure v1.2 derived from confirmed swing events."""

from dataclasses import dataclass
from typing import TypedDict

from app.engine.market_structure import SwingEvent
from app.providers.base import Candle


@dataclass(frozen=True)
class Pivot:
    index: int
    side: str
    price: float


class StructurePoint(TypedDict):
    support: float | None
    resistance: float | None
    support_line: float | None
    resistance_line: float | None
    direction: str | None
    events: list[str]


def project(first: Pivot, last: Pivot, index: int) -> float:
    return last.price + (last.price - first.price) / (last.index - first.index) * (
        index - last.index
    )


def analyze_structure(
    candles: list[Candle], swings: list[list[SwingEvent]]
) -> tuple[list[StructurePoint], list[list[Pivot]]]:
    positions = {bar.open_time: index for index, bar in enumerate(candles)}
    pivots: dict[str, list[Pivot]] = {"high": [], "low": []}
    direction: str | None = None
    last_broken: dict[str, int] = {}
    pending: dict[str, list[tuple[int, float]]] = {"high": [], "low": []}
    results: list[StructurePoint] = []
    confirmed: list[list[Pivot]] = []

    for index, (bar, events) in enumerate(zip(candles, swings, strict=True)):
        codes: list[str] = []
        levels: dict[str, float | None] = {"high": None, "low": None}
        rays: dict[str, float | None] = {"high": None, "low": None}
        for side, sign, label, wick in (
            ("high", 1, "up", float(bar.high)),
            ("low", -1, "down", float(bar.low)),
        ):
            close = float(bar.close)
            active: list[tuple[int, float]] = []
            reclaimed = False
            for deadline, price in pending[side]:
                if index <= deadline:
                    if sign * (close - price) <= 0:
                        reclaimed = True
                    else:
                        active.append((deadline, price))
            pending[side] = active
            if reclaimed:
                codes.append(f"false_breakout_{label}")
            history = pivots[side]
            if not history:
                continue
            pivot = history[-1]
            levels[side] = pivot.price
            if len(history) >= 2:
                rays[side] = project(history[-2], pivot, index)
            if last_broken.get(side) == pivot.index:
                continue
            if sign * (close - pivot.price) > 0:
                kind = "choch" if direction and direction != label else "bos"
                codes.extend((f"breakout_{label}", f"{kind}_{label}"))
                direction = label
                last_broken[side] = pivot.index
                pending[side].append((index + 3, pivot.price))
            elif sign * (wick - pivot.price) > 0:
                codes.append(f"liquidity_sweep_{label}")

        results.append(
            {
                "support": levels["low"],
                "resistance": levels["high"],
                "support_line": rays["low"],
                "resistance_line": rays["high"],
                "direction": direction,
                "events": codes,
            }
        )
        new = [
            Pivot(
                positions[event["pivot_open_time"]],
                event["side"],
                float(event["price"]),
            )
            for event in events
        ]
        for pivot in new:
            pivots[pivot.side].append(pivot)
        confirmed.append(new)
    return results, confirmed
