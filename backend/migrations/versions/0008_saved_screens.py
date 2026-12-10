"""Store single-user market screen definitions."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0008_saved_screens"
down_revision = "0007_research_snapshots"


def upgrade() -> None:
    op.create_table(
        "zyinv_saved_screens",
        sa.Column("name", sa.Text, primary_key=True),
        sa.Column("definition", JSONB, nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.execute(
        """
        ALTER TABLE zyinv_saved_screens
        ENABLE ROW LEVEL SECURITY
        """
    )


def downgrade() -> None:
    op.drop_table("zyinv_saved_screens")
