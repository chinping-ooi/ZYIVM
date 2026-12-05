"""Create the instrument registry and source-attributed OHLCV tables."""

import sqlalchemy as sa
from alembic import op

revision = "0001_market_history"
down_revision = None

TABLES = (
    "zyinv_exchanges",
    "zyinv_instruments",
    "zyinv_data_providers",
    "zyinv_instrument_mappings",
    "zyinv_market_candles",
)


def upgrade() -> None:
    op.create_table(
        "zyinv_exchanges",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column("mic", sa.String(4), nullable=False, unique=True),
        sa.Column("timezone", sa.Text, nullable=False),
    )
    op.create_table(
        "zyinv_instruments",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column(
            "exchange_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_exchanges.id"),
            nullable=False,
        ),
        sa.Column("symbol", sa.Text, nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("asset_class", sa.Text, nullable=False),
        sa.UniqueConstraint(
            "exchange_id", "symbol", name="zyinv_instrument_symbol_key"
        ),
    )
    op.create_table(
        "zyinv_data_providers",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column("code", sa.Text, nullable=False, unique=True),
    )
    op.create_table(
        "zyinv_instrument_mappings",
        sa.Column(
            "instrument_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_instruments.id"),
            primary_key=True,
        ),
        sa.Column(
            "provider_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_data_providers.id"),
            primary_key=True,
        ),
        sa.Column("provider_symbol", sa.Text, nullable=False),
        sa.UniqueConstraint(
            "provider_id", "provider_symbol", name="zyinv_provider_symbol_key"
        ),
    )
    op.create_table(
        "zyinv_market_candles",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column("instrument_id", sa.BigInteger, nullable=False),
        sa.Column("provider_id", sa.BigInteger, nullable=False),
        sa.Column("timeframe", sa.Text, nullable=False),
        sa.Column("price_basis", sa.Text, nullable=False),
        sa.Column("open_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("open_price", sa.Numeric, nullable=False),
        sa.Column("high_price", sa.Numeric, nullable=False),
        sa.Column("low_price", sa.Numeric, nullable=False),
        sa.Column("close_price", sa.Numeric, nullable=False),
        sa.Column("volume", sa.Numeric),
        sa.Column("is_closed", sa.Boolean, nullable=False),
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
        sa.ForeignKeyConstraint(
            ["instrument_id", "provider_id"],
            [
                "zyinv_instrument_mappings.instrument_id",
                "zyinv_instrument_mappings.provider_id",
            ],
            name="zyinv_candle_mapping_fk",
        ),
        sa.UniqueConstraint(
            "instrument_id",
            "provider_id",
            "timeframe",
            "price_basis",
            "open_time",
            name="zyinv_candle_series_time_key",
        ),
        sa.CheckConstraint(
            "timeframe IN ('1m', '5m', '15m', '30m', "
            "'1H', '2H', '4H', '1D', '1W', '1M')",
            name="zyinv_candle_timeframe_check",
        ),
        sa.CheckConstraint(
            "price_basis IN ('raw', 'split_adjusted', 'total_return_adjusted', "
            "'bid', 'ask', 'mid')",
            name="zyinv_candle_price_basis_check",
        ),
        sa.CheckConstraint(
            "low_price <= least(open_price, close_price) "
            "AND greatest(open_price, close_price) <= high_price "
            "AND ARRAY[open_price, high_price, low_price, close_price, volume] "
            "&& ARRAY['NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric] "
            "IS FALSE",
            name="zyinv_candle_ohlc_check",
        ),
        sa.CheckConstraint("volume >= 0", name="zyinv_candle_volume_check"),
    )
    for table in (*TABLES, "zyinv_alembic_version"):
        op.execute(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_table(table)
