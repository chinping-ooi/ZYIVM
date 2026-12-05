from collections.abc import Callable

from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.common.errors import AppError
from app.core.database import Database


def run_job[Result: BaseModel](
    database: Database,
    kind: str,
    symbol: str,
    source: str,
    operation: Callable[[], Result],
) -> Result:
    try:
        with database.engine.begin() as connection:
            job_id = connection.scalar(
                text(
                    "INSERT INTO zyinv_data_sync_jobs (kind, symbol, source, state) "
                    "VALUES (:kind,:symbol,:source,'running') RETURNING id"
                ),
                {"kind": kind, "symbol": symbol, "source": source},
            )
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable",
            "Cannot create sync job. Check database and migrations.",
        ) from None
    state = "failed"
    code = "operation_interrupted"
    message = "Data operation interrupted."
    result = None
    try:
        result = operation()
        state, code, message = "succeeded", "completed", "Data operation completed."
        return result
    except AppError as error:
        state, code, message = "failed", error.code, error.message
        raise
    except Exception:
        state, code, message = "failed", "operation_failed", "Data operation failed."
        raise AppError(code, message) from None
    finally:
        # Candle persistence commits before audit completion. A failed audit
        # remains visibly running, so a retry can safely upsert the same series.
        try:
            with database.engine.begin() as connection:
                connection.execute(
                    text(
                        "UPDATE zyinv_data_sync_jobs SET state=:state, "
                        "finished_at=now(), "
                        "result=CAST(:result AS jsonb) WHERE id=:id"
                    ),
                    {
                        "id": job_id,
                        "state": state,
                        "result": result.model_dump_json() if result else None,
                    },
                )
                connection.execute(
                    text(
                        "INSERT INTO zyinv_data_sync_logs (job_id,code,message) "
                        "VALUES (:id,:code,:message)"
                    ),
                    {"id": job_id, "code": code, "message": message},
                )
        except SQLAlchemyError:
            if state == "succeeded":
                raise AppError(
                    "audit_incomplete",
                    "Data was written but job audit could not complete. "
                    "Refresh jobs before retrying.",
                ) from None


def list_jobs(database: Database, limit: int) -> list[dict[str, object]]:
    try:
        with database.engine.connect() as connection:
            rows = connection.execute(
                text(
                    "SELECT j.*, l.code, l.message FROM zyinv_data_sync_jobs j "
                    "LEFT JOIN LATERAL (SELECT code,message FROM zyinv_data_sync_logs "
                    "WHERE job_id=j.id ORDER BY id DESC LIMIT 1) l ON true "
                    "ORDER BY j.id DESC LIMIT :limit"
                ),
                {"limit": limit},
            ).mappings()
            return [dict(row) for row in rows]
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable",
            "Cannot read sync jobs. Check database and migrations.",
        ) from None


def list_quality(
    database: Database, instrument_id: int, provider: str, after: int, limit: int
) -> list[dict[str, object]]:
    try:
        with database.engine.connect() as connection:
            rows = connection.execute(
                text(
                    "SELECT q.id,q.message,q.created_at,p.code AS provider "
                    "FROM zyinv_data_quality_logs q "
                    "JOIN zyinv_data_providers p ON p.id=q.provider_id "
                    "WHERE q.instrument_id=:id AND p.code=:provider AND q.id>:after "
                    "ORDER BY q.id LIMIT :limit"
                ),
                {
                    "id": instrument_id,
                    "provider": provider,
                    "after": after,
                    "limit": limit,
                },
            ).mappings()
            return [dict(row) for row in rows]
    except SQLAlchemyError:
        raise AppError("database_unavailable", "Cannot read quality logs.") from None
