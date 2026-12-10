"""Store prediction runs, class frequencies and tracked outcomes."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0009_predictions"
down_revision = "0008_saved_screens"


def upgrade() -> None:
    op.create_table(
        "zyinv_prediction_runs",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column("model_version", sa.Text, nullable=False),
        sa.Column("target", sa.Text, nullable=False),
        sa.Column("target_definition", JSONB, nullable=False),
        sa.Column("horizon_bars", sa.Integer, nullable=False),
        sa.Column("instrument_id", sa.BigInteger, nullable=False),
        sa.Column("provider_id", sa.Text, nullable=False),
        sa.Column("timeframe", sa.Text, nullable=False),
        sa.Column("price_basis", sa.Text, nullable=False),
        sa.Column("dataset_fingerprint", sa.Text, nullable=False),
        sa.Column("dataset_version", sa.Text, nullable=False),
        sa.Column("candle_count", sa.Integer, nullable=False),
        sa.Column("parameters", JSONB, nullable=False),
        sa.Column("metrics", JSONB, nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint("target IN ('price_direction', 'ema_flip_success')"),
        sa.CheckConstraint("horizon_bars >= 1"),
        sa.CheckConstraint("candle_count >= 1"),
    )
    op.create_table(
        "zyinv_predictions",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column(
            "run_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_prediction_runs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("as_of", sa.DateTime(timezone=True), nullable=False),
        sa.Column("horizon_bars", sa.Integer, nullable=False),
        sa.Column("predicted_class", sa.Text),
        sa.Column("historical_frequency", JSONB, nullable=False),
        sa.Column("probability", sa.Numeric(8, 6)),
        sa.Column("probability_status", sa.Text, nullable=False),
        sa.Column("evaluation_status", sa.Text, nullable=False),
        sa.Column("fold", sa.Integer),
        sa.CheckConstraint("horizon_bars >= 1"),
        sa.CheckConstraint("probability_status IN ('not_calibrated', 'calibrated')"),
        sa.CheckConstraint(
            "evaluation_status IN ('pending', 'evaluated', 'unavailable')"
        ),
        sa.CheckConstraint(
            """
            (
                probability_status = 'not_calibrated'
                AND probability IS NULL
            )
            OR (
                probability_status = 'calibrated'
                AND probability >= 0
                AND probability <= 1
            )
            """
        ),
    )
    op.create_index(
        "zyinv_predictions_run",
        "zyinv_predictions",
        ["run_id", "as_of"],
    )
    op.create_table(
        "zyinv_prediction_outcomes",
        sa.Column(
            "prediction_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_predictions.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("actual_class", sa.Text, nullable=False),
        sa.Column("outcome_time", sa.DateTime(timezone=True)),
        sa.Column("correct", sa.Boolean),
        sa.Column(
            "recorded_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.execute(
        """
        ALTER TABLE zyinv_prediction_runs
        ENABLE ROW LEVEL SECURITY
        """
    )
    op.execute(
        """
        ALTER TABLE zyinv_predictions
        ENABLE ROW LEVEL SECURITY
        """
    )
    op.execute(
        """
        ALTER TABLE zyinv_prediction_outcomes
        ENABLE ROW LEVEL SECURITY
        """
    )


def downgrade() -> None:
    op.drop_table("zyinv_prediction_outcomes")
    op.drop_table("zyinv_predictions")
    op.drop_table("zyinv_prediction_runs")
