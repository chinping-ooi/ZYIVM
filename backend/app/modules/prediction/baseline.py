"""Historical-frequency prediction baseline v1.0.

Price direction compares the close exactly `horizon` observed bars later with
the decision close. Up is higher, down is lower, and neutral is exact equality
after the same float conversion the indicator engine uses. A nonpositive close
is unavailable, matching EMA Flip outcome availability. No percent band is
applied. EMA Flip success reuses `calculate_flip` outcomes. The flip
specification's horizon is 10 bars and its target is 2 percent; those values
are recorded only when the request supplies them.

A label is knowable at an as-of bar only when its horizon bar index is at or
before that bar and its decision bar is earlier. Walk-forward freezes class
counts at the first decision of each test block, then scores the next
`test_bars` labeled decisions. Blocks do not overlap and are not shuffled.
Counts are historical frequencies. This module does not emit a probability.
"""

from dataclasses import dataclass
from datetime import datetime
from hashlib import sha256
from math import isfinite
from typing import Literal

from app.engine.ema_flip import VERSION as FLIP_VERSION
from app.engine.ema_flip import FlipRules, calculate_flip
from app.engine.ema_intelligence import VERSION as EMA_VERSION
from app.engine.ema_intelligence import calculate_ema_intelligence
from app.engine.indicators import calculate as calculate_indicators
from app.engine.indicators import validate_closed_series
from app.providers.base import Candle

MODEL_VERSION = "historical-frequency-1.0"
HISTORY_LIMIT = 10000
PRICE_CLASSES = ("up", "down", "neutral")
FLIP_CLASSES = ("success", "failure")
PROBABILITY_NOTE = "Historical class frequencies are not calibrated probabilities."
INSUFFICIENT = "Not enough knowable labels for the requested training size."
NO_CANDLES = "No closed candles are stored for this series."
OPEN_GAP = "An open candle appears before the last bar."
HISTORY_LIMIT_MESSAGE = "This series is longer than 10000 bars and is not calculated."
NO_FOLD = (
    "No out-of-sample fold started. Forward predictions use only labels "
    "whose horizon bar is already stored."
)
SHORT_FOLD = (
    "A fold has fewer test labels than the requested test window. "
    "No minimum reliable sample size is specified."
)
OMITTED_TARGETS = (
    ("Trend Continuation", "No label rule is specified."),
    ("Trend Reversal", "No label rule is specified."),
    ("Breakout", "No label rule is specified."),
    ("S/R Break", "No label rule is specified."),
    ("Target Hit", "No label rule is specified."),
    ("Volatility Change", "No label rule is specified."),
    (
        "Scikit-learn baseline",
        "FR-13 names it for a later comparison. This version records the "
        "historical-frequency baseline first.",
    ),
    (
        "Probability calibration",
        "No calibration method is specified, so probability stays empty.",
    ),
)

LabelStatus = Literal["labeled", "pending", "unavailable"]
ScoreStatus = Literal["evaluated", "pending"]
TargetName = Literal["price_direction", "ema_flip_success"]


@dataclass(frozen=True)
class Label:
    decision_index: int
    decision_time: datetime
    horizon_index: int | None
    horizon_time: datetime | None
    label: str | None
    status: LabelStatus


@dataclass(frozen=True)
class FoldResult:
    fold: int
    train_labels: int
    test_labels: int
    ties: int
    accuracy: float | None
    frequency_brier: float | None
    precision: dict[str, float | None]
    recall: dict[str, float | None]
    frequency: dict[str, float]
    sufficient: bool
    warning: str | None


@dataclass(frozen=True)
class Score:
    decision_time: datetime
    horizon_time: datetime | None
    actual: str | None
    status: ScoreStatus
    predicted_class: str | None
    frequency: dict[str, float]
    tie: bool
    fold: int | None


@dataclass(frozen=True)
class BaselineResult:
    model_version: str
    target: TargetName
    classes: tuple[str, ...]
    horizon_bars: int
    target_definition: dict[str, object]
    dataset_fingerprint: str
    dataset_version: str
    candle_count: int
    folds: tuple[FoldResult, ...]
    predictions: tuple[Score, ...]
    sample_warning: str | None
    probability_note: str


@dataclass(frozen=True)
class PendingPrediction:
    id: int
    as_of: datetime
    predicted_class: str | None
    evaluation_status: str


@dataclass(frozen=True)
class PlannedUpdate:
    prediction_id: int
    status: Literal["evaluated", "unavailable"]
    actual_class: str | None
    outcome_time: datetime | None
    correct: bool | None


def research_candles(candles: list[Candle]) -> list[Candle]:
    if not candles:
        raise ValueError(NO_CANDLES)
    if any(not candle.is_closed for candle in candles[:-1]):
        raise ValueError(OPEN_GAP)
    closed = [candle for candle in candles if candle.is_closed]
    if not closed:
        raise ValueError(NO_CANDLES)
    if len(closed) > HISTORY_LIMIT:
        raise ValueError(HISTORY_LIMIT_MESSAGE)
    validate_closed_series(closed)
    return closed


def price_direction_labels(candles: list[Candle], horizon: int) -> list[Label]:
    if horizon < 1:
        raise ValueError("Horizon must be at least one closed bar.")
    validate_closed_series(candles)
    closes = [float(candle.close) for candle in candles]
    labels: list[Label] = []
    for index, candle in enumerate(candles):
        close = closes[index]
        future_index = index + horizon
        future = candles[future_index] if future_index < len(candles) else None
        if close <= 0 or not isfinite(close):
            labels.append(
                _seen(index, candle, future_index, future, None, "unavailable")
            )
            continue
        if future is None:
            labels.append(_seen(index, candle, None, None, None, "pending"))
            continue
        later = closes[future_index]
        if later <= 0 or not isfinite(later):
            labels.append(
                _seen(index, candle, future_index, future, None, "unavailable")
            )
            continue
        if later > close:
            name = "up"
        elif later < close:
            name = "down"
        else:
            name = "neutral"
        labels.append(_seen(index, candle, future_index, future, name, "labeled"))
    return labels


def flip_labels(candles: list[Candle], rules: FlipRules) -> list[Label]:
    if rules.outcome_bars < 1:
        raise ValueError("Horizon must be at least one closed bar.")
    values = calculate_indicators(candles)
    closes = [float(candle.close) for candle in candles]
    points = calculate_flip(
        closes, calculate_ema_intelligence(closes, values), values, rules
    )
    labels: list[Label] = []
    for index, point in enumerate(points):
        if point["state"] != "confirmed":
            continue
        future_index = index + rules.outcome_bars
        future = candles[future_index] if future_index < len(candles) else None
        candle = candles[index]
        if point["evaluation_eligible"] is not True:
            labels.append(
                _seen(index, candle, future_index, future, None, "unavailable")
            )
            continue
        if future is None:
            labels.append(_seen(index, candle, None, None, None, "pending"))
            continue
        outcomes = points[future_index]["outcomes"]
        if len(outcomes) != 1:
            labels.append(
                _seen(index, candle, future_index, future, None, "unavailable")
            )
            continue
        name = "success" if outcomes[0] else "failure"
        labels.append(_seen(index, candle, future_index, future, name, "labeled"))
    return labels


def training_labels(labels: list[Label], as_of_index: int) -> list[Label]:
    return [
        label
        for label in labels
        if label.status == "labeled"
        and label.horizon_index is not None
        and label.horizon_index <= as_of_index
        and label.decision_index < as_of_index
    ]


def walk_forward(
    labels: list[Label],
    classes: tuple[str, ...],
    min_train_labels: int,
    test_bars: int,
) -> tuple[list[FoldResult], list[Score]]:
    if min_train_labels < 1 or test_bars < 1:
        raise ValueError("Training size and test window must be at least one.")
    labeled = [label for label in labels if label.status == "labeled"]
    eligible = [
        label
        for label in labeled
        if len(training_labels(labels, label.decision_index)) >= min_train_labels
    ]
    folds: list[FoldResult] = []
    scores: list[Score] = []
    offset = 0
    while offset < len(eligible):
        block = eligible[offset : offset + test_bars]
        offset += len(block)
        first = block[0].decision_index
        train = training_labels(labels, first)
        if len(train) < min_train_labels:
            continue
        counts = _counts(train, classes)
        frequency = _frequency(counts)
        predicted, tie = _mode(counts)
        scored = [
            Score(
                decision_time=label.decision_time,
                horizon_time=label.horizon_time,
                actual=label.label,
                status="evaluated",
                predicted_class=predicted,
                frequency=frequency,
                tie=tie,
                fold=len(folds) + 1,
            )
            for label in block
        ]
        folds.append(_fold(len(folds) + 1, counts, scored, classes, test_bars))
        scores.extend(scored)
    for label in labels:
        if label.status != "pending":
            continue
        train = training_labels(labels, label.decision_index)
        if len(train) < min_train_labels:
            continue
        counts = _counts(train, classes)
        predicted, tie = _mode(counts)
        scores.append(
            Score(
                decision_time=label.decision_time,
                horizon_time=None,
                actual=None,
                status="pending",
                predicted_class=predicted,
                frequency=_frequency(counts),
                tie=tie,
                fold=None,
            )
        )
    if not scores:
        raise ValueError(INSUFFICIENT)
    return folds, scores


def plan_updates(
    pending: list[PendingPrediction], labels: list[Label]
) -> list[PlannedUpdate]:
    by_time: dict[datetime, Label] = {}
    for label in labels:
        by_time.setdefault(label.decision_time, label)
    updates: list[PlannedUpdate] = []
    for row in pending:
        if row.evaluation_status != "pending":
            continue
        label = by_time.get(row.as_of)
        if label is not None and label.status == "pending":
            continue
        if label is None or label.status != "labeled" or label.label is None:
            updates.append(PlannedUpdate(row.id, "unavailable", None, None, None))
            continue
        correct = (
            None if row.predicted_class is None else row.predicted_class == label.label
        )
        updates.append(
            PlannedUpdate(row.id, "evaluated", label.label, label.horizon_time, correct)
        )
    return updates


def build_baseline(
    candles: list[Candle],
    *,
    target: TargetName,
    horizon_bars: int,
    min_train_labels: int,
    test_bars: int,
    maximum_bars: int = 30,
    strict_order: bool = False,
    minimum_separation: float = 0,
    outcome_target: float = 2,
) -> BaselineResult:
    closed = research_candles(candles)
    if target == "price_direction":
        labels = price_direction_labels(closed, horizon_bars)
        classes = PRICE_CLASSES
        definition: dict[str, object] = {
            "name": target,
            "horizon_bars": horizon_bars,
            "classes": list(classes),
            "label_rule": (
                "Up when close[t+h] > close[t], down when lower, neutral only "
                "on exact equality. A nonpositive close is unavailable."
            ),
        }
    elif target == "ema_flip_success":
        rules = FlipRules(
            maximum_bars=maximum_bars,
            strict_order=strict_order,
            minimum_separation=minimum_separation,
            outcome_bars=horizon_bars,
            outcome_target=outcome_target,
        )
        labels = flip_labels(closed, rules)
        classes = FLIP_CLASSES
        definition = {
            "name": target,
            "horizon_bars": horizon_bars,
            "classes": list(classes),
            "maximum_bars": maximum_bars,
            "strict_order": strict_order,
            "minimum_separation": minimum_separation,
            "outcome_target": outcome_target,
            "label_rule": (
                "EMA Flip v1.2 evaluated outcome. Success meets the directional "
                "return target. Pending and unavailable outcomes are not a rate."
            ),
            "engine": {
                "indicators": "1.0",
                "ema_intelligence": EMA_VERSION,
                "ema_flip": FLIP_VERSION,
            },
        }
    else:
        raise ValueError("Unsupported prediction target.")
    folds, scores = walk_forward(labels, classes, min_train_labels, test_bars)
    if not folds:
        warning: str | None = NO_FOLD
    elif any(not fold.sufficient for fold in folds):
        warning = SHORT_FOLD
    else:
        warning = None
    digest = _fingerprint(closed)
    return BaselineResult(
        model_version=MODEL_VERSION,
        target=target,
        classes=classes,
        horizon_bars=horizon_bars,
        target_definition=definition,
        dataset_fingerprint=digest,
        dataset_version=(f"{digest}:{len(closed)}:{closed[-1].open_time.isoformat()}"),
        candle_count=len(closed),
        folds=tuple(folds),
        predictions=tuple(scores),
        sample_warning=warning,
        probability_note=PROBABILITY_NOTE,
    )


def labels_for_definition(
    candles: list[Candle], definition: dict[str, object]
) -> list[Label]:
    closed = research_candles(candles)
    name = definition.get("name")
    horizon = definition.get("horizon_bars")
    if not isinstance(horizon, int) or horizon < 1:
        raise ValueError("Stored target definition cannot be read.")
    if name == "price_direction":
        return price_direction_labels(closed, horizon)
    if name != "ema_flip_success":
        raise ValueError("Stored target definition cannot be read.")
    try:
        rules = FlipRules(
            maximum_bars=_required_int(definition, "maximum_bars"),
            strict_order=_required_bool(definition, "strict_order"),
            minimum_separation=_required_float(definition, "minimum_separation"),
            outcome_bars=horizon,
            outcome_target=_required_float(definition, "outcome_target"),
        )
    except (TypeError, ValueError):
        raise ValueError("Stored target definition cannot be read.") from None
    return flip_labels(closed, rules)


def _seen(
    index: int,
    candle: Candle,
    horizon_index: int | None,
    future: Candle | None,
    name: str | None,
    status: LabelStatus,
) -> Label:
    return Label(
        decision_index=index,
        decision_time=candle.open_time,
        horizon_index=None if future is None else horizon_index,
        horizon_time=None if future is None else future.open_time,
        label=name,
        status=status,
    )


def _counts(labels: list[Label], classes: tuple[str, ...]) -> dict[str, int]:
    counts = {name: 0 for name in classes}
    for label in labels:
        if label.label in counts:
            counts[label.label] += 1
    return counts


def _frequency(counts: dict[str, int]) -> dict[str, float]:
    total = sum(counts.values())
    if total == 0:
        return {name: 0.0 for name in counts}
    return {name: count / total for name, count in counts.items()}


def _mode(counts: dict[str, int]) -> tuple[str | None, bool]:
    best = max(counts.values()) if counts else 0
    winners = [name for name, count in counts.items() if count == best and best > 0]
    if len(winners) != 1:
        return None, True
    return winners[0], False


def _fold(
    number: int,
    counts: dict[str, int],
    scored: list[Score],
    classes: tuple[str, ...],
    test_bars: int,
) -> FoldResult:
    frequency = _frequency(counts)
    decided = [row for row in scored if row.predicted_class is not None]
    correct = sum(row.actual == row.predicted_class for row in decided)
    accuracy = correct / len(decided) if decided else None
    brier = 0.0
    for row in scored:
        for name in classes:
            outcome = 1.0 if row.actual == name else 0.0
            brier += (frequency[name] - outcome) ** 2
    brier /= len(scored)
    precision: dict[str, float | None] = {}
    recall: dict[str, float | None] = {}
    for name in classes:
        predicted = [row for row in scored if row.predicted_class == name]
        actual = [row for row in scored if row.actual == name]
        hits = sum(row.actual == name for row in predicted)
        precision[name] = hits / len(predicted) if predicted else None
        recall[name] = hits / len(actual) if actual else None
    warning = None if len(scored) >= test_bars else SHORT_FOLD
    return FoldResult(
        fold=number,
        train_labels=sum(counts.values()),
        test_labels=len(scored),
        ties=sum(row.tie for row in scored),
        accuracy=accuracy,
        frequency_brier=brier,
        precision=precision,
        recall=recall,
        frequency=frequency,
        sufficient=warning is None,
        warning=warning,
    )


def _fingerprint(candles: list[Candle]) -> str:
    digest = sha256()
    for candle in candles:
        digest.update(candle.model_dump_json().encode())
        digest.update(b"\n")
    return digest.hexdigest()


def _required_int(definition: dict[str, object], key: str) -> int:
    value = definition[key]
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(key)
    return value


def _required_float(definition: dict[str, object], key: str) -> float:
    value = definition[key]
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(key)
    return float(value)


def _required_bool(definition: dict[str, object], key: str) -> bool:
    value = definition[key]
    if not isinstance(value, bool):
        raise ValueError(key)
    return value
