"""Persist time/price drawings with optimistic revisions and tombstones."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision = "0005_drawings"
down_revision = "0004_monitor_state"


def upgrade() -> None:
    op.create_table(
        "zyinv_chart_drawings",
        sa.Column("id", UUID(as_uuid=False), primary_key=True),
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
        sa.Column("price_basis", sa.Text, nullable=False),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("points", JSONB, nullable=False),
        sa.Column("version", sa.Integer, nullable=False),
        sa.Column("deleted", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.CheckConstraint(
            "kind IN ('horizontal','trend')", name="zyinv_drawing_kind_check"
        ),
    )
    op.create_index(
        "zyinv_drawing_scope_idx",
        "zyinv_chart_drawings",
        ["instrument_id", "provider_id", "price_basis"],
    )
    op.execute("ALTER TABLE zyinv_chart_drawings ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("zyinv_chart_drawings")
