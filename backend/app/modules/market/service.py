from contextlib import nullcontext
from datetime import date, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from sqlalchemy import text
from sqlalchemy.engine import Connection
from sqlalchemy.exc import SQLAlchemyError

from app.common.errors import AppError
from app.core.database import Database
from app.modules.market.quality import daily_session_issues
from app.modules.market.schemas import SyncRequest, SyncResult
from app.providers.base import Candle, PriceBasis, ProviderInstrument, Timeframe
from app.providers.yahoo import (
    fetch_stock_history,
    fetch_us_daily,
    history_base_timeframe,
)


def sync_daily(database: Database, request: SyncRequest) -> SyncResult:
    if not database.settings.yfinance_enabled:
        raise AppError("provider_disabled", "Enable YFINANCE_ENABLED in backend/.env.")
    try:
        with database.engine.begin() as connection:
            # Serialize each Yahoo symbol through fetch and commit to avoid
            # mixing adjustment vintages from concurrent range requests.
            connection.execute(text("SET LOCAL lock_timeout = '10s'"))
            connection.execute(
                text("SELECT pg_advisory_xact_lock(hashtextextended(:symbol, 0))"),
                {"symbol": "yfinance:" + request.symbol},
            )
            bounds = connection.execute(
                text(
                    "SELECT min(c.open_time), max(c.open_time) "
                    "FROM zyinv_market_candles c "
                    "JOIN zyinv_instrument_mappings m "
                    "ON m.instrument_id=c.instrument_id "
                    "AND m.provider_id=c.provider_id "
                    "JOIN zyinv_data_providers p ON p.id=c.provider_id "
                    "WHERE p.code='yfinance' AND m.provider_symbol=:symbol "
                    "AND c.timeframe=:timeframe AND c.price_basis='split_adjusted'"
                ),
                {"symbol": request.symbol, "timeframe": request.timeframe.value},
            ).one()
            timezone = ZoneInfo(
                "Asia/Kuala_Lumpur" if request.market == "MY" else "America/New_York"
            )
            start = (
                min(request.start, bounds[0].astimezone(timezone).date())
                if bounds[0]
                else request.start
            )
            end = (
                max(
                    request.end,
                    bounds[1].astimezone(timezone).date() + timedelta(days=1),
                )
                if bounds[1]
                else request.end
            )
            if request.market == "US" and request.timeframe == Timeframe.D1:
                instrument, candles = fetch_us_daily(request.symbol, start, end)
            else:
                instrument, candles = fetch_stock_history(
                    request.symbol, start, end, request.timeframe, request.market
                )
            stored_times = set(
                connection.scalars(
                    text(
                        "SELECT c.open_time FROM zyinv_market_candles c "
                        "JOIN zyinv_instrument_mappings m "
                        "ON m.instrument_id=c.instrument_id "
                        "AND m.provider_id=c.provider_id "
                        "JOIN zyinv_data_providers p ON p.id=c.provider_id "
                        "WHERE p.code='yfinance' AND m.provider_symbol=:symbol "
                        "AND c.timeframe=:timeframe AND c.price_basis='split_adjusted'"
                    ),
                    {"symbol": request.symbol, "timeframe": request.timeframe.value},
                )
            )
            if not stored_times.issubset({c.open_time for c in candles}):
                raise AppError(
                    "incomplete_history",
                    "Yahoo omitted previously stored candles. Sync was rolled back.",
                    422,
                )
            issues = (
                daily_session_issues(candles, instrument.exchange or "XNYS", start, end)
                if request.timeframe == Timeframe.D1
                else []
            )
            instrument_id = persist_candles(
                database,
                instrument,
                candles,
                "yfinance",
                tuple(issues),
                connection=connection,
            )
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable", "Check database connectivity and migrations."
        ) from None
    return SyncResult(
        instrument_id=instrument_id,
        received=len(candles),
        written=len(candles),
        timeframe=request.timeframe.value,
        source_timeframe=history_base_timeframe(request.timeframe, request.market),
        market=request.market,
        issues=issues,
    )


def persist_candles(
    database: Database,
    instrument: ProviderInstrument,
    candles: list[Candle],
    provider_code: str,
    issues: tuple[str, ...] = (),
    connection: Connection | None = None,
) -> str:
    try:
        with (
            nullcontext(connection)
            if connection is not None
            else database.engine.begin()
        ) as connection:
            exchange_id = connection.scalar(
                text(
                    "INSERT INTO zyinv_exchanges (mic, timezone) "
                    "VALUES (:mic, :timezone) "
                    "ON CONFLICT (mic) DO UPDATE SET mic = EXCLUDED.mic RETURNING id"
                ),
                {
                    "mic": instrument.exchange,
                    "timezone": instrument.timezone
                    or (
                        "Asia/Kuala_Lumpur"
                        if instrument.exchange == "XKLS"
                        else "America/New_York"
                    ),
                },
            )
            instrument_id = connection.scalar(
                text(
                    "INSERT INTO zyinv_instruments "
                    "(exchange_id, symbol, name, currency, asset_class) "
                    "VALUES (:exchange, :symbol, :name, :currency, 'stock') "
                    "ON CONFLICT (exchange_id, symbol) DO UPDATE "
                    "SET name=EXCLUDED.name "
                    "RETURNING id"
                ),
                {
                    "exchange": exchange_id,
                    "symbol": instrument.provider_symbol,
                    "name": instrument.name,
                    "currency": instrument.currency,
                },
            )
            provider_id = connection.scalar(
                text(
                    "INSERT INTO zyinv_data_providers (code) VALUES (:code) "
                    "ON CONFLICT (code) DO UPDATE SET code=EXCLUDED.code RETURNING id"
                ),
                {"code": provider_code},
            )
            connection.execute(
                text(
                    "INSERT INTO zyinv_instrument_mappings "
                    "(instrument_id, provider_id, provider_symbol) "
                    "VALUES (:id, :provider, :symbol) "
                    "ON CONFLICT (instrument_id, provider_id) DO UPDATE "
                    "SET provider_symbol=EXCLUDED.provider_symbol"
                ),
                {
                    "id": instrument_id,
                    "provider": provider_id,
                    "symbol": instrument.provider_symbol,
                },
            )
            if candles:
                connection.execute(
                    text(
                        "INSERT INTO zyinv_market_candles "
                        "(instrument_id, provider_id, timeframe, price_basis, "
                        "open_time, "
                        "open_price, high_price, low_price, close_price, "
                        "volume, is_closed) "
                        "VALUES (:id, :provider, :timeframe, :basis, :time, "
                        ":open, :high, :low, :close, :volume, :closed) "
                        "ON CONFLICT ON CONSTRAINT zyinv_candle_series_time_key "
                        "DO UPDATE SET open_price=EXCLUDED.open_price, "
                        "high_price=EXCLUDED.high_price, low_price=EXCLUDED.low_price, "
                        "close_price=EXCLUDED.close_price, volume=EXCLUDED.volume, "
                        "is_closed=EXCLUDED.is_closed, updated_at=now()"
                    ),
                    [
                        {
                            "id": instrument_id,
                            "provider": provider_id,
                            "time": candle.open_time,
                            "timeframe": candle.timeframe.value,
                            "basis": candle.price_basis.value,
                            "closed": candle.is_closed,
                            "open": candle.open,
                            "high": candle.high,
                            "low": candle.low,
                            "close": candle.close,
                            "volume": candle.volume,
                        }
                        for candle in candles
                    ],
                )
            if issues:
                connection.execute(
                    text(
                        "INSERT INTO zyinv_data_quality_logs "
                        "(instrument_id, provider_id, message) "
                        "VALUES (:id, :provider, :message)"
                    ),
                    [
                        {"id": instrument_id, "provider": provider_id, "message": issue}
                        for issue in issues
                    ],
                )
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable",
            "Database operation failed. Check connectivity and migrations.",
        ) from None
    return str(instrument_id)


def read_daily(
    database: Database,
    instrument_id: int,
    start: datetime,
    end: datetime,
    limit: int,
    provider: str = "yfinance",
    timeframe: Timeframe = Timeframe.D1,
    price_basis: PriceBasis = PriceBasis.SPLIT_ADJUSTED,
    latest: bool = False,
) -> list[Candle]:
    if start.utcoffset() is None or end.utcoffset() is None or start >= end:
        raise AppError("invalid_range", "Provide timezone-aware start < end.", 422)
    try:
        with database.engine.connect() as connection:
            rows = (
                connection.execute(
                    text(
                        "SELECT c.*, p.code FROM zyinv_market_candles c "
                        "JOIN zyinv_data_providers p ON p.id=c.provider_id "
                        "WHERE c.instrument_id=:id AND p.code=:provider "
                        "AND c.timeframe=:timeframe AND c.price_basis=:basis "
                        "AND c.open_time >= :start AND c.open_time < :end "
                        f"ORDER BY c.open_time {'DESC' if latest else 'ASC'} "
                        "LIMIT :limit"
                    ),
                    {
                        "id": instrument_id,
                        "start": start,
                        "end": end,
                        "limit": limit,
                        "provider": provider,
                        "timeframe": timeframe.value,
                        "basis": price_basis.value,
                    },
                )
                .mappings()
                .all()
            )
            if latest:
                rows = list(reversed(rows))
            return [
                Candle(
                    instrument_id=str(row["instrument_id"]),
                    provider_id=row["code"],
                    timeframe=row["timeframe"],
                    price_basis=row["price_basis"],
                    open_time=row["open_time"],
                    open=row["open_price"],
                    high=row["high_price"],
                    low=row["low_price"],
                    close=row["close_price"],
                    volume=row["volume"],
                    is_closed=row["is_closed"],
                )
                for row in rows
            ]
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable",
            "Database operation failed. Check connectivity and migrations.",
        ) from None


def sync_incremental(
    database: Database,
    symbol: str,
    end: date,
    timeframe: Timeframe = Timeframe.D1,
    market: Literal["US", "MY"] = "US",
) -> SyncResult:
    try:
        with database.engine.connect() as connection:
            latest = connection.scalar(
                text(
                    "SELECT max(c.open_time) FROM zyinv_market_candles c "
                    "JOIN zyinv_instrument_mappings m "
                    "ON m.instrument_id=c.instrument_id "
                    "AND m.provider_id=c.provider_id "
                    "JOIN zyinv_data_providers p ON p.id=c.provider_id "
                    "WHERE p.code='yfinance' AND m.provider_symbol=:symbol "
                    "AND c.timeframe=:timeframe AND c.price_basis='split_adjusted'"
                ),
                {"symbol": symbol, "timeframe": timeframe.value},
            )
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable", "Cannot read incremental watermark."
        ) from None
    if latest is None:
        raise AppError(
            "history_required",
            "Sync an initial date range before incremental sync.",
            422,
        )
    timezone = ZoneInfo("Asia/Kuala_Lumpur" if market == "MY" else "America/New_York")
    local_date = latest.astimezone(timezone).date()
    if end <= local_date:
        raise AppError(
            "invalid_range", "End must be after the latest stored session.", 422
        )
    return sync_daily(
        database,
        SyncRequest(
            symbol=symbol, start=local_date, end=end, timeframe=timeframe, market=market
        ),
    )


def stored_series(database: Database) -> list[dict[str, object]]:
    try:
        with database.engine.connect() as connection:
            rows = connection.execute(
                text(
                    "SELECT i.id::text AS instrument_id, i.symbol, i.name, "
                    "e.mic AS exchange, "
                    "i.currency, p.code AS provider_id, c.timeframe, c.price_basis, "
                    "min(c.open_time) AS first_time, max(c.open_time) AS last_time, "
                    "max(c.updated_at) AS updated_at, count(*) AS candle_count "
                    "FROM zyinv_market_candles c "
                    "JOIN zyinv_instruments i ON i.id=c.instrument_id "
                    "JOIN zyinv_exchanges e ON e.id=i.exchange_id "
                    "JOIN zyinv_data_providers p ON p.id=c.provider_id "
                    "GROUP BY i.id,e.mic,p.code,c.timeframe,c.price_basis "
                    "ORDER BY i.symbol,p.code,c.timeframe,c.price_basis LIMIT 500"
                )
            ).mappings()
            return [dict(row) for row in rows]
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable",
            "Cannot read stored series. Check database and migrations.",
        ) from None
