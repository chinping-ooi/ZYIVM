"""Store the chart watchlist roster independently of research candle series."""

import sqlalchemy as sa
from alembic import op

revision = "0006_watchlist_roster"
down_revision = "0005_drawings"


def upgrade() -> None:
    op.create_table(
        "zyinv_watchlist_symbols",
        sa.Column(
            "watchlist_id",
            sa.BigInteger,
            sa.ForeignKey("zyinv_watchlists.id"),
            primary_key=True,
        ),
        sa.Column("chart_symbol", sa.Text, primary_key=True),
        sa.Column("position", sa.Integer, nullable=False),
        sa.UniqueConstraint(
            "watchlist_id", "position", name="zyinv_watchlist_symbol_position"
        ),
    )
    op.execute("ALTER TABLE zyinv_watchlist_symbols ENABLE ROW LEVEL SECURITY")
    op.execute(
        "INSERT INTO zyinv_watchlists (name) VALUES ('Main') "
        "ON CONFLICT (name) DO NOTHING"
    )
    op.execute(
        """
        INSERT INTO zyinv_watchlist_symbols (watchlist_id, chart_symbol, position)
        SELECT list.id, seed.chart_symbol, seed.position
        FROM zyinv_watchlists AS list
        CROSS JOIN (VALUES
            ('NASDAQ:NVDA', 1),
            ('PEPPERSTONE:SPOTCRUDE', 2),
            ('PEPPERSTONE:USDX', 3),
            ('CAPITALCOM:DXY', 4),
            ('TVC:SILVER', 5),
            ('FXPRO:GAUUSD', 6),
            ('OANDA:XAUUSD', 7),
            ('OANDA:EURUSD', 8),
            ('OANDA:GBPUSD', 9),
            ('OANDA:AUDUSD', 10),
            ('OANDA:NZDUSD', 11),
            ('OANDA:USDCAD', 12),
            ('OANDA:USDCHF', 13),
            ('COINBASE:BTCUSD', 14),
            ('IG:NASDAQ', 15),
            ('NASDAQ:AAPL', 16),
            ('MYX:MAYBANK', 17)
        ) AS seed(chart_symbol, position)
        WHERE list.name = 'Main'
        """
    )


def downgrade() -> None:
    op.drop_table("zyinv_watchlist_symbols")
