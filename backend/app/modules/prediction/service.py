import json
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.common.errors import AppError
from app.core.database import Database
from app.modules.market.service import read_daily
from app.modules.prediction.baseline import (
    HISTORY_LIMIT,
    HISTORY_LIMIT_MESSAGE,
    INSUFFICIENT,
    NO_CANDLES,
    OMITTED_TARGETS,
    BaselineResult,
    PendingPrediction,
    PlannedUpdate,
    Score,
    build_baseline,
    labels_for_definition,
    plan_updates,
)
from app.modules.prediction.schemas import (
    FoldMetric,
    OmittedTarget,
    PredictionPoint,
    PredictionRequest,
    PredictionRun,
    RunMetrics,
    RunSummary,
)
from app.providers.base import Candle, PriceBasis, Timeframe

DATABASE_ERROR = "Database operation failed. Check connectivity and migrations."


def create_run(database: Database, body: PredictionRequest) -> PredictionRun:
    candles = _read(
        database,
        body.instrument_id,
        body.provider_id,
        body.timeframe,
        body.price_basis,
    )
    try:
        built = build_baseline(
            candles,
            target=body.target,
            horizon_bars=body.horizon_bars,
            min_train_labels=body.min_train_labels,
            test_bars=body.test_bars,
            maximum_bars=body.maximum_bars,
            strict_order=body.strict_order,
            minimum_separation=body.minimum_separation,
            outcome_target=body.outcome_target,
        )
    except ValueError as error:
        raise _failure(error) from None
    metrics = _metrics(built)
    parameters = body.model_dump(mode="json")
    try:
        with database.engine.begin() as connection:
            identity = _identity(connection, body.instrument_id)
            inserted = (
                connection.execute(
                    text(
                        """
                        INSERT INTO zyinv_prediction_runs (
                            model_version,
                            target,
                            target_definition,
                            horizon_bars,
                            instrument_id,
                            provider_id,
                            timeframe,
                            price_basis,
                            dataset_fingerprint,
                            dataset_version,
                            candle_count,
                            parameters,
                            metrics
                        )
                        VALUES (
                            :model_version,
                            :target,
                            CAST(:target_definition AS jsonb),
                            :horizon_bars,
                            :instrument_id,
                            :provider_id,
                            :timeframe,
                            :price_basis,
                            :dataset_fingerprint,
                            :dataset_version,
                            :candle_count,
                            CAST(:parameters AS jsonb),
                            CAST(:metrics AS jsonb)
                        )
                        RETURNING id, created_at
                        """
                    ),
                    {
                        "model_version": built.model_version,
                        "target": built.target,
                        "target_definition": _dump(built.target_definition),
                        "horizon_bars": built.horizon_bars,
                        "instrument_id": body.instrument_id,
                        "provider_id": body.provider_id,
                        "timeframe": body.timeframe.value,
                        "price_basis": body.price_basis.value,
                        "dataset_fingerprint": built.dataset_fingerprint,
                        "dataset_version": built.dataset_version,
                        "candle_count": built.candle_count,
                        "parameters": _dump(parameters),
                        "metrics": _dump(metrics.model_dump(mode="json")),
                    },
                )
                .mappings()
                .one()
            )
            points = [
                _insert_prediction(connection, int(inserted["id"]), built, score)
                for score in built.predictions
            ]
    except SQLAlchemyError:
        raise AppError("database_unavailable", DATABASE_ERROR) from None
    return PredictionRun(
        id=int(inserted["id"]),
        model_version=built.model_version,
        target=built.target,
        target_definition=built.target_definition,
        horizon_bars=built.horizon_bars,
        instrument_id=body.instrument_id,
        symbol=identity[0],
        exchange=identity[1],
        provider_id=body.provider_id,
        timeframe=body.timeframe.value,
        price_basis=body.price_basis.value,
        dataset_fingerprint=built.dataset_fingerprint,
        dataset_version=built.dataset_version,
        candle_count=built.candle_count,
        parameters=parameters,
        metrics=metrics,
        created_at=inserted["created_at"],
        predictions=points,
    )


def list_runs(database: Database) -> list[RunSummary]:
    try:
        with database.engine.connect() as connection:
            rows = (
                connection.execute(text(_RUN_COLUMNS + _RUN_FROM + _RUN_LIMIT))
                .mappings()
                .all()
            )
    except SQLAlchemyError:
        raise AppError("database_unavailable", DATABASE_ERROR) from None
    return [_summary(dict(row)) for row in rows]


def get_run(database: Database, run_id: int) -> PredictionRun:
    return _load(database, run_id)


def evaluate_run(database: Database, run_id: int) -> PredictionRun:
    current = _load(database, run_id)
    candles = _read(
        database,
        current.instrument_id,
        current.provider_id,
        _timeframe(current.timeframe),
        _basis(current.price_basis),
    )
    try:
        labels = labels_for_definition(candles, current.target_definition)
    except ValueError as error:
        raise _failure(error) from None
    updates = plan_updates(
        [
            PendingPrediction(
                point.id,
                point.as_of,
                point.predicted_class,
                point.evaluation_status,
            )
            for point in current.predictions
        ],
        labels,
    )
    if not updates:
        return current
    _apply(database, updates)
    return _load(database, run_id)


def _read(
    database: Database,
    instrument_id: int,
    provider_id: str,
    timeframe: Timeframe,
    price_basis: PriceBasis,
) -> list[Candle]:
    return read_daily(
        database,
        instrument_id,
        datetime(1970, 1, 1, tzinfo=UTC),
        datetime(2100, 1, 1, tzinfo=UTC),
        HISTORY_LIMIT + 1,
        provider_id,
        timeframe,
        price_basis,
    )


def _insert_prediction(
    connection: Any, run_id: int, built: BaselineResult, score: Score
) -> PredictionPoint:
    inserted = (
        connection.execute(
            text(
                """
                INSERT INTO zyinv_predictions (
                    run_id,
                    as_of,
                    horizon_bars,
                    predicted_class,
                    historical_frequency,
                    probability,
                    probability_status,
                    evaluation_status,
                    fold
                )
                VALUES (
                    :run_id,
                    :as_of,
                    :horizon_bars,
                    :predicted_class,
                    CAST(:historical_frequency AS jsonb),
                    NULL,
                    'not_calibrated',
                    :evaluation_status,
                    :fold
                )
                RETURNING id
                """
            ),
            {
                "run_id": run_id,
                "as_of": score.decision_time,
                "horizon_bars": built.horizon_bars,
                "predicted_class": score.predicted_class,
                "historical_frequency": _dump(score.frequency),
                "evaluation_status": score.status,
                "fold": score.fold,
            },
        )
        .mappings()
        .one()
    )
    actual = score.actual if score.status == "evaluated" else None
    correct = _correct(score)
    if actual is not None:
        connection.execute(
            text(
                """
                INSERT INTO zyinv_prediction_outcomes (
                    prediction_id,
                    actual_class,
                    outcome_time,
                    correct
                )
                VALUES (
                    :prediction_id,
                    :actual_class,
                    :outcome_time,
                    :correct
                )
                """
            ),
            {
                "prediction_id": int(inserted["id"]),
                "actual_class": actual,
                "outcome_time": score.horizon_time,
                "correct": correct,
            },
        )
    return PredictionPoint(
        id=int(inserted["id"]),
        as_of=score.decision_time,
        horizon_bars=built.horizon_bars,
        predicted_class=score.predicted_class,
        historical_frequency=score.frequency,
        probability=None,
        probability_status="not_calibrated",
        evaluation_status=score.status,
        fold=score.fold,
        actual_class=actual,
        outcome_time=score.horizon_time if actual is not None else None,
        correct=correct,
    )


def _apply(database: Database, updates: list[PlannedUpdate]) -> None:
    try:
        with database.engine.begin() as connection:
            for update in updates:
                connection.execute(
                    text(
                        """
                        UPDATE zyinv_predictions
                        SET evaluation_status = :status
                        WHERE id = :id
                          AND evaluation_status = 'pending'
                        """
                    ),
                    {"id": update.prediction_id, "status": update.status},
                )
                if update.status != "evaluated" or update.actual_class is None:
                    continue
                connection.execute(
                    text(
                        """
                        INSERT INTO zyinv_prediction_outcomes (
                            prediction_id,
                            actual_class,
                            outcome_time,
                            correct
                        )
                        VALUES (
                            :prediction_id,
                            :actual_class,
                            :outcome_time,
                            :correct
                        )
                        ON CONFLICT (prediction_id) DO NOTHING
                        """
                    ),
                    {
                        "prediction_id": update.prediction_id,
                        "actual_class": update.actual_class,
                        "outcome_time": update.outcome_time,
                        "correct": update.correct,
                    },
                )
    except SQLAlchemyError:
        raise AppError("database_unavailable", DATABASE_ERROR) from None


def _load(database: Database, run_id: int) -> PredictionRun:
    try:
        with database.engine.connect() as connection:
            row = (
                connection.execute(
                    text(_RUN_COLUMNS + _RUN_FROM + "WHERE r.id = :run_id"),
                    {"run_id": run_id},
                )
                .mappings()
                .first()
            )
            points = []
            if row is not None:
                points = (
                    connection.execute(
                        text(
                            """
                            SELECT
                                p.id,
                                p.as_of,
                                p.horizon_bars,
                                p.predicted_class,
                                p.historical_frequency,
                                p.probability,
                                p.probability_status,
                                p.evaluation_status,
                                p.fold,
                                o.actual_class,
                                o.outcome_time,
                                o.correct
                            FROM zyinv_predictions p
                            LEFT JOIN zyinv_prediction_outcomes o
                                ON o.prediction_id = p.id
                            WHERE p.run_id = :run_id
                            ORDER BY p.as_of, p.id
                            """
                        ),
                        {"run_id": run_id},
                    )
                    .mappings()
                    .all()
                )
    except SQLAlchemyError:
        raise AppError("database_unavailable", DATABASE_ERROR) from None
    if row is None:
        raise AppError("prediction_not_found", "No prediction run with that id.", 404)
    try:
        return _run(dict(row), [dict(point) for point in points])
    except ValueError as error:
        raise AppError(
            "invalid_stored_run", "Stored prediction run cannot be read.", 422
        ) from error


def _identity(connection: Any, instrument_id: int) -> tuple[str | None, str | None]:
    row = (
        connection.execute(
            text(
                """
                SELECT i.symbol, e.mic AS exchange
                FROM zyinv_instruments i
                LEFT JOIN zyinv_exchanges e ON e.id = i.exchange_id
                WHERE i.id = :instrument_id
                """
            ),
            {"instrument_id": instrument_id},
        )
        .mappings()
        .first()
    )
    if row is None:
        return None, None
    symbol = row["symbol"] if isinstance(row["symbol"], str) else None
    exchange = row["exchange"] if isinstance(row["exchange"], str) else None
    return symbol, exchange


def _metrics(built: BaselineResult) -> RunMetrics:
    evaluated = sum(score.status == "evaluated" for score in built.predictions)
    pending = sum(score.status == "pending" for score in built.predictions)
    return RunMetrics(
        folds=[FoldMetric.model_validate(fold.__dict__) for fold in built.folds],
        test_labels=sum(fold.test_labels for fold in built.folds),
        pending=pending,
        evaluated=evaluated,
        sample_warning=built.sample_warning,
        probability_note=built.probability_note,
        omitted_targets=[
            OmittedTarget(name=name, reason=reason) for name, reason in OMITTED_TARGETS
        ],
    )


def _summary(row: dict[str, Any]) -> RunSummary:
    metrics = _stored_metrics(row["metrics"])
    return RunSummary(
        id=int(row["id"]),
        model_version=_text(row["model_version"]),
        target=_target(row["target"]),
        horizon_bars=int(row["horizon_bars"]),
        instrument_id=int(row["instrument_id"]),
        symbol=row["symbol"] if isinstance(row["symbol"], str) else None,
        exchange=row["exchange"] if isinstance(row["exchange"], str) else None,
        provider_id=_text(row["provider_id"]),
        timeframe=_text(row["timeframe"]),
        price_basis=_text(row["price_basis"]),
        dataset_version=_text(row["dataset_version"]),
        candle_count=int(row["candle_count"]),
        created_at=_time(row["created_at"]),
        test_labels=metrics.test_labels,
        pending=metrics.pending,
        evaluated=metrics.evaluated,
        sample_warning=metrics.sample_warning,
        probability_note=metrics.probability_note,
    )


def _run(row: dict[str, Any], points: list[dict[str, Any]]) -> PredictionRun:
    definition = row["target_definition"]
    parameters = row["parameters"]
    if not isinstance(definition, dict) or not isinstance(parameters, dict):
        raise ValueError("stored json")
    return PredictionRun(
        id=int(row["id"]),
        model_version=_text(row["model_version"]),
        target=_target(row["target"]),
        target_definition=definition,
        horizon_bars=int(row["horizon_bars"]),
        instrument_id=int(row["instrument_id"]),
        symbol=row["symbol"] if isinstance(row["symbol"], str) else None,
        exchange=row["exchange"] if isinstance(row["exchange"], str) else None,
        provider_id=_text(row["provider_id"]),
        timeframe=_text(row["timeframe"]),
        price_basis=_text(row["price_basis"]),
        dataset_fingerprint=_text(row["dataset_fingerprint"]),
        dataset_version=_text(row["dataset_version"]),
        candle_count=int(row["candle_count"]),
        parameters=parameters,
        metrics=_stored_metrics(row["metrics"]),
        created_at=_time(row["created_at"]),
        predictions=[_point(point) for point in points],
    )


def _point(row: dict[str, Any]) -> PredictionPoint:
    status = row["evaluation_status"]
    probability_status = row["probability_status"]
    if status not in {"pending", "evaluated", "unavailable"}:
        raise ValueError("status")
    if probability_status not in {"not_calibrated", "calibrated"}:
        raise ValueError("probability")
    actual = row["actual_class"] if isinstance(row["actual_class"], str) else None
    return PredictionPoint(
        id=int(row["id"]),
        as_of=_time(row["as_of"]),
        horizon_bars=int(row["horizon_bars"]),
        predicted_class=(
            row["predicted_class"] if isinstance(row["predicted_class"], str) else None
        ),
        historical_frequency=_frequency(row["historical_frequency"]),
        probability=_probability(row["probability"]),
        probability_status=probability_status,
        evaluation_status=status,
        fold=int(row["fold"]) if isinstance(row["fold"], int) else None,
        actual_class=actual,
        outcome_time=_time(row["outcome_time"]) if row["outcome_time"] else None,
        correct=row["correct"] if isinstance(row["correct"], bool) else None,
    )


def _stored_metrics(value: object) -> RunMetrics:
    try:
        return RunMetrics.model_validate(value)
    except ValueError as error:
        raise ValueError("metrics") from error


def _frequency(value: object) -> dict[str, float]:
    if not isinstance(value, dict):
        raise ValueError("frequency")
    parsed: dict[str, float] = {}
    for key, item in value.items():
        if (
            not isinstance(key, str)
            or isinstance(item, bool)
            or not isinstance(item, (int, float))
        ):
            raise ValueError("frequency")
        parsed[key] = float(item)
    return parsed


def _probability(value: object) -> float | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float, Decimal)):
        raise ValueError("probability")
    return float(value)


def _correct(score: Score) -> bool | None:
    if score.status != "evaluated" or score.predicted_class is None:
        return None
    return score.predicted_class == score.actual


def _failure(error: ValueError) -> AppError:
    message = str(error)
    if message == HISTORY_LIMIT_MESSAGE:
        code = "history_limit"
    elif message == NO_CANDLES:
        code = "no_stored_candles"
    elif message == INSUFFICIENT:
        code = "insufficient_sample"
    else:
        code = "invalid_series"
    return AppError(code, message, 422)


def _target(value: object) -> Any:
    if value not in {"price_direction", "ema_flip_success"}:
        raise ValueError("target")
    return value


def _text(value: object) -> str:
    if not isinstance(value, str):
        raise ValueError("text")
    return value


def _time(value: object) -> datetime:
    if not isinstance(value, datetime):
        raise ValueError("time")
    return value


def _timeframe(value: str) -> Timeframe:
    try:
        return Timeframe(value)
    except ValueError:
        raise AppError(
            "invalid_stored_run", "Stored series identity cannot be read.", 422
        ) from None


def _basis(value: str) -> PriceBasis:
    try:
        return PriceBasis(value)
    except ValueError:
        raise AppError(
            "invalid_stored_run", "Stored series identity cannot be read.", 422
        ) from None


def _dump(value: object) -> str:
    return json.dumps(value, allow_nan=False, separators=(",", ":"))


_RUN_COLUMNS = """
SELECT
    r.id,
    r.model_version,
    r.target,
    r.target_definition,
    r.horizon_bars,
    r.instrument_id,
    i.symbol,
    e.mic AS exchange,
    r.provider_id,
    r.timeframe,
    r.price_basis,
    r.dataset_fingerprint,
    r.dataset_version,
    r.candle_count,
    r.parameters,
    r.metrics,
    r.created_at
"""
_RUN_FROM = """
FROM zyinv_prediction_runs r
LEFT JOIN zyinv_instruments i ON i.id = r.instrument_id
LEFT JOIN zyinv_exchanges e ON e.id = i.exchange_id
"""
_RUN_LIMIT = """
ORDER BY r.id DESC
LIMIT 20
"""
