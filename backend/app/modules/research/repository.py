import json
from hashlib import sha256

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.common.errors import AppError
from app.core.database import Database


def save_snapshot(
    database: Database, kind: str, subject: str, provider: str, payload: dict
) -> dict:
    encoded = json.dumps(
        payload, sort_keys=True, separators=(",", ":"), allow_nan=False
    )
    fingerprint = sha256(
        f"{kind}\n{subject}\n{provider}\n{encoded}".encode()
    ).hexdigest()
    try:
        with database.engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO zyinv_research_snapshots "
                    "(kind, subject, provider, fingerprint, payload) "
                    "VALUES (:kind, :subject, :provider, :fingerprint, "
                    "CAST(:payload AS jsonb)) ON CONFLICT (fingerprint) DO NOTHING"
                ),
                {
                    "kind": kind,
                    "subject": subject,
                    "provider": provider,
                    "fingerprint": fingerprint,
                    "payload": encoded,
                },
            )
            row = (
                connection.execute(
                    text(
                        "SELECT id, kind, subject, provider, fingerprint, retrieved_at "
                        "FROM zyinv_research_snapshots WHERE fingerprint=:fingerprint"
                    ),
                    {"fingerprint": fingerprint},
                )
                .mappings()
                .one()
            )
            return dict(row)
    except SQLAlchemyError:
        raise AppError(
            "research_storage_unavailable",
            (
                "Research storage unavailable. Check the database connection and "
                "run migrations."
            ),
        ) from None


def snapshots(database: Database, snapshot_id: int | None = None) -> list[dict]:
    try:
        with database.engine.connect() as connection:
            if snapshot_id is not None:
                rows = (
                    connection.execute(
                        text("SELECT * FROM zyinv_research_snapshots WHERE id=:id"),
                        {"id": snapshot_id},
                    )
                    .mappings()
                    .all()
                )
            else:
                rows = (
                    connection.execute(
                        text(
                            "SELECT id, kind, subject, provider, fingerprint, "
                            "retrieved_at FROM zyinv_research_snapshots "
                            "ORDER BY retrieved_at DESC, id DESC LIMIT 200"
                        )
                    )
                    .mappings()
                    .all()
                )
            return [dict(row) for row in rows]
    except SQLAlchemyError:
        raise AppError(
            "research_storage_unavailable",
            (
                "Research storage unavailable. Check the database connection and "
                "run migrations."
            ),
        ) from None
