"""Independent market-regime axes, Market Regime v1.2."""

from collections import deque
from statistics import median

from app.engine.ema_flip import FlipPoint
from app.engine.ema_intelligence import EmaIntelligence
from app.engine.structure_analysis import StructurePoint

VERSION = "1.2"


def classify_regimes(
    closes: list[float],
    atr: list[float | None],
    ema: list[EmaIntelligence],
    flip: list[FlipPoint],
    structure: list[StructurePoint],
) -> list[list[str]]:
    history: deque[float] = deque(maxlen=20)
    output = []
    for close, average_range, point, phase, market in zip(
        closes, atr, ema, flip, structure, strict=True
    ):
        labels = []
        alignment = point["alignment"]
        if alignment:
            labels.append(
                "mixed_alignment" if alignment == "mixed" else f"{alignment}_trend"
            )
        slope = point["slopes_percent"]["20"]
        if slope is None:
            labels.append("trend_strength_unavailable")
        elif abs(slope) >= 1:
            labels.append("strong_trend_strength")
        elif abs(slope) >= 0.5:
            labels.append("moderate_trend_strength")
        else:
            labels.append("weak_trend_strength")

        volatility_label = "volatility_unavailable"
        if average_range is not None and close > 0:
            volatility = average_range / close
            if len(history) == 20 and (baseline := median(history)) > 0:
                if volatility <= 0.67 * baseline:
                    volatility_label = "low_volatility"
                elif volatility >= 1.5 * baseline:
                    volatility_label = "high_volatility"
                else:
                    volatility_label = "normal_volatility"
            history.append(volatility)
        labels.append(volatility_label)
        if "compression" in phase["conditions"]:
            labels.append("compression")
        labels.extend(
            event for event in market["events"] if event.startswith("breakout_")
        )
        if any(event.startswith("choch_") for event in market["events"]):
            labels.append("potential_reversal")
        labels.extend(
            event for event in phase["conditions"] if event.endswith("_exhaustion")
        )
        output.append(labels)
    return output
