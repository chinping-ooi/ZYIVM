"""Persist data quality issues alongside imported candles."""

import sqlalchemy as sa
from alembic import op

revision = "0002_quality_logs"
down_revision = "0001_market_history"


def upgrade() -> None:
    op.create_table(
        "zyinv_data_quality_logs",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column(
            "instrument_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_instruments.id"),
            nullable=False,
        ),
        sa.Column(
            "provider_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_data_providers.id"),
            nullable=False,
        ),
        sa.Column("message", sa.Text, nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.execute("ALTER TABLE zyinv_data_quality_logs ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("zyinv_data_quality_logs")
