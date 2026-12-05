"""Audit manual data operations and their failures."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0003_sync_jobs"
down_revision = "0002_quality_logs"


def upgrade() -> None:
    op.create_table(
        "zyinv_data_sync_jobs",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("symbol", sa.Text, nullable=False),
        sa.Column("source", sa.Text, nullable=False),
        sa.Column("state", sa.Text, nullable=False),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
        sa.Column("result", JSONB),
        sa.CheckConstraint(
            "state IN ('running','succeeded','failed')", name="zyinv_job_state_check"
        ),
    )
    op.create_table(
        "zyinv_data_sync_logs",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column(
            "job_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_data_sync_jobs.id"),
            nullable=False,
        ),
        sa.Column("code", sa.Text, nullable=False),
        sa.Column("message", sa.Text, nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("zyinv_sync_log_job_idx", "zyinv_data_sync_logs", ["job_id", "id"])
    for table in ("zyinv_data_sync_jobs", "zyinv_data_sync_logs"):
        op.execute(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    op.drop_table("zyinv_data_sync_logs")
    op.drop_table("zyinv_data_sync_jobs")
