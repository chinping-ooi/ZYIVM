"""Persist single-user watchlist and business chart configuration."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0004_monitor_state"
down_revision = "0003_sync_jobs"


def upgrade() -> None:
    op.create_table(
        "zyinv_watchlists",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column("name", sa.Text, nullable=False, unique=True),
    )
    op.create_table(
        "zyinv_watchlist_items",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column(
            "watchlist_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_watchlists.id"),
            nullable=False,
        ),
        sa.Column(
            "instrument_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_instruments.id"),
            nullable=False,
        ),
        sa.Column("provider", sa.Text, nullable=False),
        sa.Column("timeframe", sa.Text, nullable=False),
        sa.Column("price_basis", sa.Text, nullable=False),
        sa.UniqueConstraint(
            "watchlist_id",
            "instrument_id",
            "provider",
            "timeframe",
            "price_basis",
            name="zyinv_watchlist_series_key",
        ),
    )
    op.create_table(
        "zyinv_chart_layouts",
        sa.Column("name", sa.Text, primary_key=True),
        sa.Column("version", sa.Integer, nullable=False),
        sa.Column("config", JSONB, nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    for table in ("zyinv_watchlists", "zyinv_watchlist_items", "zyinv_chart_layouts"):
        op.execute(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    op.drop_table("zyinv_chart_layouts")
    op.drop_table("zyinv_watchlist_items")
    op.drop_table("zyinv_watchlists")
