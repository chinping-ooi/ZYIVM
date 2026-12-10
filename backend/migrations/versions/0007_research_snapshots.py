"""Immutable source snapshots for financial and macro research."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0007_research_snapshots"
down_revision = "0006_watchlist_roster"


def upgrade() -> None:
    op.create_table(
        "zyinv_research_snapshots",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("subject", sa.Text, nullable=False),
        sa.Column("provider", sa.Text, nullable=False),
        sa.Column("fingerprint", sa.Text, nullable=False, unique=True),
        sa.Column("payload", JSONB, nullable=False),
        sa.Column(
            "retrieved_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint("kind IN ('financial', 'macro')"),
    )
    op.create_index(
        "zyinv_research_subject", "zyinv_research_snapshots", ["kind", "subject"]
    )
    op.execute("ALTER TABLE zyinv_research_snapshots ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("zyinv_research_snapshots")
