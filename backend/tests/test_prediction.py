from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app.common.errors import AppError
from app.engine.ema_flip import FlipRules, calculate_flip
from app.engine.ema_intelligence import calculate_ema_intelligence
from app.engine.indicators import calculate
from app.modules.prediction.baseline import (
    PRICE_CLASSES,
    Label,
    PendingPrediction,
    PlannedUpdate,
    build_baseline,
    flip_labels,
    plan_updates,
    price_direction_labels,
    research_candles,
    training_labels,
    walk_forward,
)
from app.modules.prediction.schemas import PredictionRequest
from app.modules.prediction.service import create_run
from app.providers.base import Candle, PriceBasis, Timeframe


def series(closes: list[int] | list[float]) -> list[Candle]:
    start = datetime(2020, 1, 1, tzinfo=UTC)
    rows = []
    for index, close in enumerate(closes):
        price = Decimal(str(close))
        rows.append(
            Candle(
                instrument_id="1",
                provider_id="yfinance",
                timeframe=Timeframe.D1,
                price_basis=PriceBasis.SPLIT_ADJUSTED,
                open_time=start + timedelta(days=index),
                open=price,
                high=price + Decimal("1"),
                low=price - Decimal("1"),
                close=price,
                is_closed=True,
            )
        )
    return rows


def request_body(**changes: object) -> PredictionRequest:
    values: dict[str, object] = {
        "instrument_id": 1,
        "provider_id": "yfinance",
        "timeframe": Timeframe.D1,
        "price_basis": PriceBasis.SPLIT_ADJUSTED,
        "target": "price_direction",
        "horizon_bars": 5,
        "min_train_labels": 5,
        "test_bars": 5,
    }
    values.update(changes)
    return PredictionRequest.model_validate(values)


def test_price_direction_labels_use_exact_equality_and_nonpositive_closes():
    labels = price_direction_labels(series([5, 5, 6, 4, 0, 3]), 2)
    assert [(label.label, label.status) for label in labels] == [
        ("up", "labeled"),
        ("down", "labeled"),
        (None, "unavailable"),
        ("down", "labeled"),
        (None, "unavailable"),
        (None, "pending"),
    ]
    assert labels[0].horizon_index == 2
    assert labels[5].horizon_index is None
    neutral = price_direction_labels(series([8, 8, 8]), 2)
    assert neutral[0].label == "neutral"
    assert neutral[0].status == "labeled"


def test_flip_labels_match_the_shared_outcome_boolean():
    failure = series([100] * 200 + [130, 128])
    rules = FlipRules(strict_order=True, outcome_bars=1, outcome_target=2)
    closes = [float(candle.close) for candle in failure]
    values = calculate(failure)
    points = calculate_flip(
        closes, calculate_ema_intelligence(closes, values), values, rules
    )
    labels = flip_labels(failure, rules)
    assert points[201]["outcomes"] == [False]
    assert labels[0].decision_index == 200
    assert labels[0].label == "failure"
    assert labels[0].status == "labeled"
    pending = flip_labels(failure[:-1], rules)
    assert pending[0].status == "pending"
    assert pending[0].label is None

    success = series([100] * 200 + [70, 65])
    success_labels = flip_labels(success, rules)
    assert success_labels[0].label == "success"
    unavailable = flip_labels(series([100] * 200 + [0, 1]), FlipRules(outcome_bars=1))
    assert unavailable[0].status == "unavailable"
    assert unavailable[0].label is None


def test_one_flip_cannot_train_on_its_own_outcome():
    candles = series([100] * 200 + [130, 128])
    with pytest.raises(ValueError, match="Not enough knowable labels"):
        build_baseline(
            candles,
            target="ema_flip_success",
            horizon_bars=1,
            min_train_labels=1,
            test_bars=1,
            strict_order=True,
            outcome_target=2,
        )


def test_walk_forward_does_not_train_on_the_future_close():
    candles = series([10] * 20 + [50])
    labels = price_direction_labels(candles, 5)
    built = build_baseline(
        candles,
        target="price_direction",
        horizon_bars=5,
        min_train_labels=5,
        test_bars=5,
    )
    earlier = build_baseline(
        series([10] * 21),
        target="price_direction",
        horizon_bars=5,
        min_train_labels=5,
        test_bars=5,
    )
    assert built.folds[0].frequency == earlier.folds[0].frequency
    assert built.folds[0].frequency["neutral"] == 1
    assert built.sample_warning is not None
    indexes = {label.decision_time: label.decision_index for label in labels}
    seen: list[int] = []
    for fold in built.folds:
        members = [row for row in built.predictions if row.fold == fold.fold]
        member_indexes = [indexes[row.decision_time] for row in members]
        assert member_indexes == sorted(member_indexes)
        if seen:
            assert min(member_indexes) > max(seen)
        seen.extend(member_indexes)
        train = training_labels(labels, member_indexes[0])
        assert train
        assert all(
            label.horizon_index is not None and label.horizon_index <= member_indexes[0]
            for label in train
        )
        assert not set(member_indexes).intersection(
            label.decision_index for label in train
        )
    up = next(row for row in built.predictions if row.actual == "up")
    assert up.predicted_class == "neutral"
    assert up.frequency["up"] == 0
    assert built.predictions[-1].status == "pending"
    assert built.predictions[-1].frequency["up"] == pytest.approx(1 / 16)


def test_a_tie_does_not_invent_a_class():
    start = datetime(2024, 1, 1, tzinfo=UTC)
    labels = []
    for index, name in enumerate(("up", "up", "up", "down", "down", "down")):
        moment = start + timedelta(days=index)
        labels.append(Label(index, moment, index, moment, name, "labeled"))
    moment = start + timedelta(days=6)
    labels.append(Label(6, moment, 7, start + timedelta(days=7), "up", "labeled"))
    folds, scores = walk_forward(labels, PRICE_CLASSES, 6, 1)
    assert len(folds) == 1
    assert folds[0].ties == 1
    assert folds[0].accuracy is None
    assert scores[0].predicted_class is None
    assert scores[0].tie is True
    assert [label.label for label in training_labels(labels, 6)] == [
        "up",
        "up",
        "up",
        "down",
        "down",
        "down",
    ]


def test_outcome_tracking_waits_for_the_horizon_bar_and_does_not_refit():
    short = series([10] * 20)
    labels = price_direction_labels(short, 5)
    assert labels[15].status == "pending"
    built = build_baseline(
        short,
        target="price_direction",
        horizon_bars=5,
        min_train_labels=5,
        test_bars=5,
    )
    pending = next(
        row
        for row in built.predictions
        if row.decision_time == labels[15].decision_time
    )
    assert pending.status == "pending"
    assert pending.predicted_class == "neutral"
    stored = PendingPrediction(
        4, pending.decision_time, pending.predicted_class, "pending"
    )
    assert plan_updates([stored], labels) == []
    longer = series([10] * 20 + [50])
    resolved = plan_updates([stored], price_direction_labels(longer, 5))
    assert resolved == [
        PlannedUpdate(4, "evaluated", "up", longer[20].open_time, False)
    ]
    tied = plan_updates(
        [PendingPrediction(4, pending.decision_time, None, "pending")],
        price_direction_labels(longer, 5),
    )
    assert tied[0].actual_class == "up"
    assert tied[0].correct is None
    assert (
        plan_updates(
            [PendingPrediction(4, pending.decision_time, "neutral", "evaluated")],
            price_direction_labels(longer, 5),
        )
        == []
    )
    missing = plan_updates(
        [PendingPrediction(8, datetime(1999, 1, 1, tzinfo=UTC), "up", "pending")],
        labels,
    )
    assert missing[0].status == "unavailable"
    assert missing[0].actual_class is None


def test_closed_history_keeps_limits_explicit():
    with pytest.raises(ValueError, match="No closed candles"):
        research_candles([])
    trailing = series([10, 11])
    trailing[-1] = trailing[-1].model_copy(update={"is_closed": False})
    assert len(research_candles(trailing)) == 1
    gap = series([10, 11, 12])
    gap[1] = gap[1].model_copy(update={"is_closed": False})
    with pytest.raises(ValueError, match="open candle"):
        research_candles(gap)
    with pytest.raises(ValueError, match="10000"):
        research_candles(series([10] * 10001))


class _Rows:
    def __init__(self, rows: list[dict[str, object]]) -> None:
        self._rows = rows

    def mappings(self) -> "_Rows":
        return self

    def one(self) -> dict[str, object]:
        return self._rows[0]

    def first(self) -> dict[str, object] | None:
        return self._rows[0] if self._rows else None


class _Connection:
    def __init__(self) -> None:
        self.statements: list[tuple[str, dict[str, object]]] = []
        self.prediction_id = 0

    def __enter__(self) -> "_Connection":
        return self

    def __exit__(self, *_args: object) -> bool:
        return False

    def execute(
        self, statement: object, params: dict[str, object] | None = None
    ) -> _Rows:
        sql = getattr(statement, "text", str(statement))
        bound = params or {}
        self.statements.append((sql, bound))
        if "SELECT i.symbol" in sql:
            return _Rows([{"symbol": "AAPL", "exchange": "XNAS"}])
        if "INSERT INTO zyinv_prediction_runs" in sql:
            return _Rows([{"id": 9, "created_at": datetime(2024, 1, 2, tzinfo=UTC)}])
        if "INSERT INTO zyinv_predictions" in sql:
            assert "NULL" in sql
            assert "not_calibrated" in sql
            assert "probability" not in bound
            self.prediction_id += 1
            return _Rows([{"id": self.prediction_id}])
        if "INSERT INTO zyinv_prediction_outcomes" in sql:
            return _Rows([{}])
        raise AssertionError(sql)


class _Database:
    def __init__(self) -> None:
        self.connection = _Connection()
        self.engine = self

    def begin(self) -> _Connection:
        return self.connection


def test_saved_run_stores_frequencies_separately_from_probability(
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(
        "app.modules.prediction.service.read_daily",
        lambda *_args, **_kwargs: series([10] * 20 + [50]),
    )
    database = _Database()
    result = create_run(database, request_body())  # type: ignore[arg-type]
    assert result.model_version == "historical-frequency-1.0"
    assert result.symbol == "AAPL"
    assert result.metrics.probability_note.startswith("Historical class frequencies")
    assert all(point.probability is None for point in result.predictions)
    assert all(
        point.probability_status == "not_calibrated" for point in result.predictions
    )
    up = next(point for point in result.predictions if point.actual_class == "up")
    assert up.predicted_class == "neutral"
    assert up.historical_frequency["up"] == 0
    outcomes = [
        params
        for sql, params in database.connection.statements
        if "INSERT INTO zyinv_prediction_outcomes" in sql
    ]
    evaluated = [
        point for point in result.predictions if point.evaluation_status == "evaluated"
    ]
    assert len(outcomes) == len(evaluated)
    pending = [
        point for point in result.predictions if point.evaluation_status == "pending"
    ]
    assert pending
    assert not any(params.get("actual_class") is None for params in outcomes)


def test_prediction_requests_reject_unknown_rules_and_start_without_a_database(
    client: TestClient,
):
    assert (
        client.post("/api/v1/predictions/runs", json={"target": "sklearn"}).status_code
        == 422
    )
    priced = {
        "instrument_id": 1,
        "provider_id": "yfinance",
        "timeframe": "1D",
        "price_basis": "split_adjusted",
        "target": "price_direction",
        "horizon_bars": 5,
        "min_train_labels": 5,
        "test_bars": 5,
        "outcome_target": 9,
    }
    assert client.post("/api/v1/predictions/runs", json=priced).status_code == 422
    missing = client.post(
        "/api/v1/predictions/runs", json={**priced, "outcome_target": 2}
    )
    assert missing.status_code == 503
    assert missing.json()["error"]["code"] == "database_configuration_required"
    assert client.get("/api/v1/predictions/runs").status_code == 503


def test_short_and_empty_series_do_not_invent_a_prediction(
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(
        "app.modules.prediction.service.read_daily",
        lambda *_args, **_kwargs: series([10] * 4),
    )
    with pytest.raises(AppError) as caught:
        create_run(None, request_body())  # type: ignore[arg-type]
    assert caught.value.code == "insufficient_sample"
    monkeypatch.setattr(
        "app.modules.prediction.service.read_daily",
        lambda *_args, **_kwargs: [],
    )
    with pytest.raises(AppError) as empty:
        create_run(None, request_body())  # type: ignore[arg-type]
    assert empty.value.code == "no_stored_candles"
