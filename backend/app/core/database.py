from collections.abc import Iterator

from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError
from sqlalchemy.orm import Session

from app.common.errors import AppError
from app.core.config import Settings


def database_configuration_error(settings: Settings) -> str | None:
    connection_string = settings.database_url.get_secret_value().strip()
    if not connection_string:
        return "Set DATABASE_URL in the backend environment."
    try:
        url = make_url(connection_string)
        valid = (
            url.drivername in {"postgres", "postgresql", "postgresql+psycopg"}
            and bool(url.host)
            and bool(url.database)
            and bool(url.username)
        )
    except (ArgumentError, ValueError):
        valid = False
    if not valid:
        return "DATABASE_URL must be a valid PostgreSQL connection string."
    return None


class Database:
    """Create the engine lazily; application startup never opens a connection."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._engine: Engine | None = None

    @property
    def engine(self) -> Engine:
        message = database_configuration_error(self.settings)
        if message:
            raise AppError("database_configuration_required", message)
        if self._engine is None:
            url = make_url(self.settings.database_url.get_secret_value().strip())
            self._engine = create_engine(
                url.set(drivername="postgresql+psycopg"),
                pool_pre_ping=True,
                hide_parameters=True,
                connect_args={"connect_timeout": 5},
            )
        return self._engine

    def session(self) -> Iterator[Session]:
        with Session(self.engine) as session:
            yield session

    def dispose(self) -> None:
        if self._engine is not None:
            self._engine.dispose()
            self._engine = None
