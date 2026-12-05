from alembic import context
from sqlalchemy.engine import Connection

from app.core.config import get_settings
from app.core.database import Database


def migrate(connection: Connection) -> None:
    context.configure(connection=connection, version_table="zyinv_alembic_version")
    with context.begin_transaction():
        context.run_migrations()


if context.is_offline_mode():
    context.configure(dialect_name="postgresql", version_table="zyinv_alembic_version")
    with context.begin_transaction():
        context.run_migrations()
else:
    supplied_connection = context.config.attributes.get("connection")
    if supplied_connection is not None:
        migrate(supplied_connection)
    else:
        database = Database(get_settings())
        try:
            with database.engine.connect() as connection:
                migrate(connection)
        finally:
            database.dispose()
