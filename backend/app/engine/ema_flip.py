"""EMA Flip v1.2, including causal outcome observations."""

from dataclasses import dataclass, field
from math import isclose, isfinite
from typing import Literal, TypedDict

from app.engine.ema_intelligence import PERIODS, EmaIntelligence

VERSION = "1.2"
TARGETS = PERIODS[1:]
Direction = Literal["up", "down"]


@dataclass(frozen=True)
class FlipRules:
    maximum_bars: int = 30
    strict_order: bool = False
    minimum_separation: float = 0
    outcome_bars: int = 10
    outcome_target: float = 2


class FlipPoint(TypedDict):
    state: str
    direction: Direction | None
    crossed: list[int]
    age: int | None
    outcomes: list[bool]
    evaluation_eligible: bool | None
    conditions: list[str]


@dataclass
class Sequence:
    direction: Direction
    start: int
    crossed: list[int] = field(default_factory=list)


def calculate_flip(
    closes: list[float],
    ema: list[EmaIntelligence],
    indicators: dict[str, list[float | None]],
    rules: FlipRules,
) -> list[FlipPoint]:
    sequence: Sequence | None = None
    evaluations: dict[int, list[tuple[Direction, float]]] = {}
    result: list[FlipPoint] = []
    was_compressed = False

    target_return = rules.outcome_target / 100
    for index, (close, point) in enumerate(zip(closes, ema, strict=True)):
        state = "idle"
        evaluation_eligible = None
        conditions: list[str] = []
        spread = point["spread_percent"]
        compressed = spread is not None and spread <= 1
        if compressed:
            conditions.append("compression")
            if not was_compressed:
                conditions.append("compression_entered")
        was_compressed = compressed
        prior_spread = ema[index - 1]["spread_percent"] if index else None
        distance = point["close_to_ema20_percent"]
        alignment = point["alignment"]
        if alignment in ("bullish", "bearish"):
            if (
                spread is not None
                and prior_spread is not None
                and spread >= 2
                and spread > prior_spread
            ):
                conditions.append(f"{alignment}_expansion")
            opposite = (
                point["crossed_below"]
                if alignment == "bullish"
                else point["crossed_above"]
            )
            direction_factor = 1 if alignment == "bullish" else -1
            if (
                distance is not None
                and direction_factor * distance >= 5
                and 10 in opposite
            ):
                conditions.append(f"{alignment}_exhaustion")

        up, down = point["crossed_above"], point["crossed_below"]
        if sequence is None and index and alignment and ema[index - 1]["alignment"]:
            if bool(up) != bool(down):
                sequence = Sequence("up" if up else "down", index)
                state = "started"
        if sequence is not None:
            age = index - sequence.start + 1
            forward, back = (up, down) if sequence.direction == "up" else (down, up)
            crossed = [target for target in forward if target not in sequence.crossed]
            if age > rules.maximum_bars:
                state = "expired"
            elif set(back).intersection(sequence.crossed) or (
                rules.strict_order
                and crossed
                != list(
                    TARGETS[
                        len(sequence.crossed) : len(sequence.crossed) + len(crossed)
                    ]
                )
            ):
                state = "failed"
            else:
                sequence.crossed.extend(crossed)
                if len(sequence.crossed) == len(TARGETS):
                    state = "completed"
                    reference = indicators["ema_5"][index]
                    sign = 1 if sequence.direction == "up" else -1
                    if reference is not None and all(
                        (target := indicators[f"ema_{period}"][index]) is not None
                        and sign * (reference - target) > 0
                        and sign * (reference - target)
                        >= abs(target) * rules.minimum_separation / 100
                        for period in TARGETS
                    ):
                        state = "confirmed"
                        evaluation_eligible = close > 0
                        if evaluation_eligible:
                            evaluations.setdefault(
                                index + rules.outcome_bars, []
                            ).append((sequence.direction, close))
                elif state != "started":
                    state = "in_progress"
        outcomes = []
        for direction, baseline in evaluations.pop(index, []):
            if close <= 0:
                continue
            directional_return = (close / baseline - 1) * (
                1 if direction == "up" else -1
            )
            if not isfinite(directional_return):
                continue
            outcomes.append(
                directional_return >= target_return
                or isclose(directional_return, target_return, rel_tol=0, abs_tol=1e-12)
            )
        result.append(
            {
                "state": state,
                "direction": sequence.direction if sequence else None,
                "crossed": list(sequence.crossed) if sequence else [],
                "age": index - sequence.start + 1 if sequence else None,
                "conditions": conditions,
                "outcomes": outcomes,
                "evaluation_eligible": evaluation_eligible,
            }
        )
        if state in ("confirmed", "failed", "expired"):
            sequence = None
    return result


def summarize_flip_outcomes(
    points: list[FlipPoint], first_index: int, outcome_bars: int
) -> dict[str, int | float | None]:
    confirmed = evaluated = pending = unavailable = successful = 0
    for index in range(first_index, len(points)):
        point = points[index]
        if point["state"] != "confirmed":
            continue
        confirmed += 1
        due = index + outcome_bars
        if point["evaluation_eligible"] is False:
            unavailable += 1
        elif due >= len(points):
            pending += 1
        elif outcomes := points[due]["outcomes"]:
            evaluated += 1
            successful += int(outcomes[0])
        else:
            unavailable += 1
    return {
        "confirmed": confirmed,
        "evaluated": evaluated,
        "pending": pending,
        "unavailable": unavailable,
        "successful": successful,
        "success_rate_percent": successful * 100 / evaluated if evaluated else None,
    }
