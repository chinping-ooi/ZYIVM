import json
import re
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.common.errors import AppError
from app.core.database import Database
from app.engine.ema_intelligence import VERSION as EMA_INTELLIGENCE_VERSION
from app.modules.market.service import read_daily
from app.modules.screener.fundamentals import FundamentalState, match_fundamentals
from app.modules.screener.metrics import (
    FUNDAMENTAL_RANGES,
    HISTORY_LIMIT,
    TechnicalMetrics,
    classify_row,
    market_label,
    sort_rows,
    technical_metrics,
)
from app.modules.screener.schemas import (
    OmittedFilter,
    SavedScreen,
    SavedScreenWrite,
    ScreenEngine,
    ScreenFilters,
    ScreenResult,
    ScreenRow,
    ScreenScope,
)
from app.providers.base import PriceBasis, Timeframe

SCREEN_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}")
SCOPE_NOTE = (
    "Only stored candles for the selected timeframe are screened. Each row keeps "
    "one provider and one price basis. Bars stay in UTC; Asia/Kuala_Lumpur is "
    "display only and does not change aggregation. Fundamental ratios use the "
    "latest single-provider snapshot whose subject equals the symbol, then "
    "financial_analysis v1.0 on the latest eligible annual report. A series "
    f"longer than {HISTORY_LIMIT} bars is not calculated."
)
OMITTED_FILTERS = (
    OmittedFilter(
        name="EMA Flip",
        reason=(
            "The flip lifecycle is specified for analysis. No screener trigger "
            "threshold is written, so none is inferred."
        ),
    ),
    OmittedFilter(
        name="BOS",
        reason=(
            "Break of structure is specified for chart analysis, not as a "
            "screener predicate."
        ),
    ),
    OmittedFilter(
        name="CHoCH",
        reason=(
            "Change of character is specified for chart analysis, not as a "
            "screener predicate."
        ),
    ),
    OmittedFilter(
        name="Prediction probability",
        reason=(
            "The historical-frequency baseline is not a calibrated probability, "
            "and no screener threshold is specified."
        ),
    ),
    OmittedFilter(
        name="Macro series",
        reason=(
            "Macro snapshots are economic series, not attributes of a traded "
            "symbol. No symbol join is specified."
        ),
    ),
    OmittedFilter(
        name="SEC CIK to ticker",
        reason=(
            "Stored SEC snapshots use a CIK subject. No symbol-to-CIK map is "
            "specified, so those snapshots are not applied to tickers."
        ),
    ),
    OmittedFilter(
        name="DCF and peer comparison",
        reason="Fundamental Research v1.0 defers DCF and peer models.",
    ),
)


def screen_name(name: str) -> str:
    cleaned = name.strip()
    if SCREEN_NAME.fullmatch(cleaned) is None:
        raise AppError(
            "invalid_screen_name",
            "Use 1–80 letters, numbers, spaces, dots, underscores or hyphens.",
            422,
        )
    return cleaned


def list_candidates(database: Database, filters: ScreenFilters) -> list[dict[str, Any]]:
    try:
        with database.engine.connect() as connection:
            rows = (
                connection.execute(
                    text(
                        """
                        SELECT
                            i.id::text AS instrument_id,
                            i.symbol,
                            i.name,
                            i.asset_class,
                            e.mic AS exchange,
                            i.currency,
                            p.code AS provider_id,
                            c.timeframe,
                            c.price_basis,
                            count(*) AS candle_count,
                            max(c.updated_at) AS updated_at
                        FROM zyinv_market_candles AS c
                        JOIN zyinv_instruments AS i
                            ON i.id = c.instrument_id
                        JOIN zyinv_exchanges AS e
                            ON e.id = i.exchange_id
                        JOIN zyinv_data_providers AS p
                            ON p.id = c.provider_id
                        WHERE c.timeframe = :timeframe
                            AND (
                                CAST(:provider AS text) IS NULL
                                OR p.code = :provider
                            )
                            AND (
                                CAST(:basis AS text) IS NULL
                                OR c.price_basis = :basis
                            )
                            AND (
                                CAST(:exchange AS text) IS NULL
                                OR e.mic = :exchange
                            )
                        GROUP BY
                            i.id,
                            i.symbol,
                            i.name,
                            i.asset_class,
                            e.mic,
                            i.currency,
                            p.code,
                            c.timeframe,
                            c.price_basis
                        ORDER BY i.symbol, p.code, c.price_basis
                        """
                    ),
                    {
                        "timeframe": filters.timeframe.value,
                        "provider": filters.provider_id,
                        "basis": (
                            filters.price_basis.value if filters.price_basis else None
                        ),
                        "exchange": filters.exchange,
                    },
                )
                .mappings()
                .all()
            )
            return [dict(row) for row in rows]
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable",
            "Database operation failed. Check connectivity and migrations.",
        ) from None


def list_financial_snapshots(database: Database) -> list[dict[str, Any]]:
    try:
        with database.engine.connect() as connection:
            rows = (
                connection.execute(
                    text(
                        """
                        SELECT
                            id,
                            subject,
                            provider,
                            payload,
                            retrieved_at
                        FROM zyinv_research_snapshots
                        WHERE kind = 'financial'
                        """
                    )
                )
                .mappings()
                .all()
            )
            return [dict(row) for row in rows]
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable",
            "Database operation failed. Check connectivity and migrations.",
        ) from None


def _identity_match(candidate: dict[str, Any], filters: ScreenFilters) -> bool:
    label = market_label(str(candidate["exchange"]), str(candidate["asset_class"]))
    if filters.market is not None and label != filters.market:
        return False
    if filters.query:
        haystack = f"{candidate['symbol']} {candidate['name']}".casefold()
        if filters.query.casefold() not in haystack:
            return False
    return True


def _missing_fields(
    technical: TechnicalMetrics,
    fundamental_status: FundamentalState,
    metrics: dict[str, float | None],
    filters: ScreenFilters,
) -> list[str]:
    missing = list(technical.missing)
    active = False
    for key, low_name, high_name in FUNDAMENTAL_RANGES:
        low = getattr(filters, low_name)
        high = getattr(filters, high_name)
        if low is None and high is None:
            continue
        active = True
        if fundamental_status == "matched" and metrics.get(key) is None:
            missing.append(key)
    if active and fundamental_status != "matched":
        missing.append("fundamentals")
    return missing


def _row(
    candidate: dict[str, Any],
    technical: TechnicalMetrics,
    fundamental_status: FundamentalState,
    provider: str | None,
    snapshot_id: int | None,
    period_end: str | None,
    published: str | None,
    currency: str | None,
    metrics: dict[str, float | None],
    filters: ScreenFilters,
) -> ScreenRow:
    return ScreenRow(
        instrument_id=str(candidate["instrument_id"]),
        symbol=str(candidate["symbol"]),
        name=str(candidate["name"]),
        exchange=str(candidate["exchange"]),
        asset_class=str(candidate["asset_class"]),
        currency=str(candidate["currency"]),
        market=market_label(str(candidate["exchange"]), str(candidate["asset_class"])),
        provider_id=str(candidate["provider_id"]),
        timeframe=str(candidate["timeframe"]),
        price_basis=str(candidate["price_basis"]),
        candle_count=int(candidate["candle_count"]),
        updated_at=candidate["updated_at"],
        as_of=technical.as_of,
        close=technical.close,
        volume=technical.volume,
        rsi=technical.rsi,
        volatility_percent=technical.volatility_percent,
        trend=technical.trend,
        ema_status=list(technical.ema_status),
        missing=_missing_fields(technical, fundamental_status, metrics, filters),
        status=technical.status,
        fundamental_status=fundamental_status,
        fundamental_provider=provider,
        fundamental_snapshot_id=snapshot_id,
        fundamental_period_end=period_end,
        fundamental_published=published,
        fundamental_currency=currency,
        fundamental_metrics=metrics,
    )


def run_screen(database: Database, filters: ScreenFilters) -> ScreenResult:
    candidates = list_candidates(database, filters)
    snapshots = list_financial_snapshots(database)
    as_of = filters.fundamental_as_of or datetime.now(UTC).date()
    matched: list[ScreenRow] = []
    incomplete: list[ScreenRow] = []
    excluded = 0
    evaluated = 0
    for candidate in candidates:
        if not _identity_match(candidate, filters):
            continue
        evaluated += 1
        fundamentals = match_fundamentals(snapshots, str(candidate["symbol"]), as_of)
        count = int(candidate["candle_count"])
        if count > HISTORY_LIMIT:
            technical = TechnicalMetrics(status="history_limit", missing=("history",))
        else:
            candles = read_daily(
                database,
                int(candidate["instrument_id"]),
                datetime(1970, 1, 1, tzinfo=UTC),
                datetime(2100, 1, 1, tzinfo=UTC),
                count,
                str(candidate["provider_id"]),
                Timeframe(str(candidate["timeframe"])),
                PriceBasis(str(candidate["price_basis"])),
            )
            if len(candles) > HISTORY_LIMIT:
                technical = TechnicalMetrics(
                    status="history_limit", missing=("history",)
                )
            else:
                technical = technical_metrics(candles, filters.indicator_period)
        row = _row(
            candidate,
            technical,
            fundamentals.status,
            fundamentals.provider,
            fundamentals.snapshot_id,
            fundamentals.period_end,
            fundamentals.published,
            fundamentals.currency,
            fundamentals.metrics if fundamentals.status == "matched" else {},
            filters,
        )
        outcome = classify_row(row, filters)
        if outcome == "match":
            matched.append(row)
        elif outcome == "incomplete":
            incomplete.append(row)
        else:
            excluded += 1
    return ScreenResult(
        scope=ScreenScope(
            timeframe=filters.timeframe.value,
            market=filters.market,
            exchange=filters.exchange,
            provider_id=filters.provider_id,
            price_basis=filters.price_basis.value if filters.price_basis else None,
            query=filters.query,
            indicator_period=filters.indicator_period,
            fundamental_as_of=as_of,
            synced_series=len(candidates),
            evaluated_series=evaluated,
            matched_count=len(matched),
            incomplete_count=len(incomplete),
            excluded_count=excluded,
            evaluated_at=datetime.now(UTC),
            note=SCOPE_NOTE,
        ),
        engine=ScreenEngine(
            ema_intelligence=EMA_INTELLIGENCE_VERSION,
            indicator_period=filters.indicator_period,
        ),
        omitted_filters=list(OMITTED_FILTERS),
        matched=sort_rows(matched, filters.sort, filters.descending),
        incomplete=sort_rows(incomplete, "symbol", False),
    )


def _saved(row: dict[str, Any]) -> SavedScreen:
    raw = row["definition"]
    filters = None
    valid = False
    try:
        if isinstance(raw, str):
            raw = json.loads(raw)
        filters = ScreenFilters.model_validate(raw)
        valid = True
    except (ValueError, TypeError, json.JSONDecodeError):
        filters = None
        valid = False
    return SavedScreen(
        name=str(row["name"]),
        filters=filters,
        valid=valid,
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def list_screens(database: Database) -> list[SavedScreen]:
    try:
        with database.engine.connect() as connection:
            rows = (
                connection.execute(
                    text(
                        """
                        SELECT name, definition, created_at, updated_at
                        FROM zyinv_saved_screens
                        ORDER BY name
                        """
                    )
                )
                .mappings()
                .all()
            )
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable",
            "Database operation failed. Check connectivity and migrations.",
        ) from None
    return [_saved(dict(row)) for row in rows]


def save_screen(database: Database, body: SavedScreenWrite) -> SavedScreen:
    name = screen_name(body.name)
    encoded = json.dumps(body.filters.model_dump(mode="json"), allow_nan=False)
    try:
        with database.engine.begin() as connection:
            row = (
                connection.execute(
                    text(
                        """
                        INSERT INTO zyinv_saved_screens (name, definition)
                        VALUES (:name, CAST(:definition AS jsonb))
                        ON CONFLICT (name) DO UPDATE
                        SET definition = EXCLUDED.definition,
                            updated_at = now()
                        RETURNING name, definition, created_at, updated_at
                        """
                    ),
                    {"name": name, "definition": encoded},
                )
                .mappings()
                .one()
            )
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable",
            "Database operation failed. Check connectivity and migrations.",
        ) from None
    return _saved(dict(row))


def delete_screen(database: Database, name: str) -> SavedScreen:
    cleaned = screen_name(name)
    try:
        with database.engine.begin() as connection:
            row = (
                connection.execute(
                    text(
                        """
                        DELETE FROM zyinv_saved_screens
                        WHERE name = :name
                        RETURNING name, definition, created_at, updated_at
                        """
                    ),
                    {"name": cleaned},
                )
                .mappings()
                .first()
            )
    except SQLAlchemyError:
        raise AppError(
            "database_unavailable",
            "Database operation failed. Check connectivity and migrations.",
        ) from None
    if row is None:
        raise AppError("screen_not_found", "No saved screen with that name.", 404)
    return _saved(dict(row))
