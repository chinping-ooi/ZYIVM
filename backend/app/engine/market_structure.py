"""Confirmed swing events, defined in docs/research/MARKET_STRUCTURE.md."""

from datetime import datetime
from decimal import Decimal
from typing import Literal, TypedDict

from app.engine.indicators import validate_closed_series
from app.providers.base import Candle

VERSION = "1.2"
SWING_WIDTH = 2


class SwingEvent(TypedDict):
    side: Literal["high", "low"]
    label: Literal["H", "HH", "LH", "L", "HL", "LL"]
    pivot_open_time: datetime
    price: str


def calculate_market_structure(candles: list[Candle]) -> list[list[SwingEvent]]:
    """Index each event by its confirmation bar, never by its pivot bar."""
    validate_closed_series(candles)
    result: list[list[SwingEvent]] = [[] for _ in candles]
    previous_high: Decimal | None = None
    previous_low: Decimal | None = None

    for confirmation in range(2 * SWING_WIDTH, len(candles)):
        pivot_index = confirmation - SWING_WIDTH
        pivot = candles[pivot_index]
        neighbors = (
            candles[pivot_index - SWING_WIDTH : pivot_index]
            + candles[pivot_index + 1 : confirmation + 1]
        )
        if all(pivot.high > other.high for other in neighbors):
            high_label: Literal["H", "HH", "LH"] = "H"
            if previous_high is not None:
                if pivot.high > previous_high:
                    high_label = "HH"
                elif pivot.high < previous_high:
                    high_label = "LH"
            result[confirmation].append(
                {
                    "side": "high",
                    "label": high_label,
                    "pivot_open_time": pivot.open_time,
                    "price": str(pivot.high),
                }
            )
            previous_high = pivot.high
        if all(pivot.low < other.low for other in neighbors):
            low_label: Literal["L", "HL", "LL"] = "L"
            if previous_low is not None:
                if pivot.low > previous_low:
                    low_label = "HL"
                elif pivot.low < previous_low:
                    low_label = "LL"
            result[confirmation].append(
                {
                    "side": "low",
                    "label": low_label,
                    "pivot_open_time": pivot.open_time,
                    "price": str(pivot.low),
                }
            )
            previous_low = pivot.low
    return result
