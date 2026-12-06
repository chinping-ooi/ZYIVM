from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, Query, Request, UploadFile
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from app.common.errors import AppError
from app.engine.ema_flip import (
    VERSION as EMA_FLIP_VERSION,
)
from app.engine.ema_flip import FlipRules, calculate_flip, summarize_flip_outcomes
from app.engine.ema_intelligence import (
    DEFAULT_DISTANCE_PAIR,
    DEFAULT_SLOPE_LOOKBACK,
    align_higher_timeframe,
    calculate_ema_intelligence,
)
from app.engine.ema_intelligence import VERSION as EMA_INTELLIGENCE_VERSION
from app.engine.indicators import calculate
from app.engine.market_regime import VERSION as REGIME_VERSION
from app.engine.market_regime import classify_regimes
from app.engine.market_structure import VERSION as MARKET_STRUCTURE_VERSION
from app.engine.market_structure import calculate_market_structure
from app.engine.patterns import detect_patterns
from app.engine.sessions import stock_session
from app.engine.structure_analysis import analyze_structure
from app.modules.market.imports import import_candles
from app.modules.market.jobs import list_jobs, list_quality, run_job
from app.modules.market.schemas import (
    ImportMapping,
    ImportResult,
    IncrementalSyncRequest,
    SyncRequest,
    SyncResult,
)
from app.modules.market.service import (
    read_daily,
    stored_series,
    sync_daily,
    sync_incremental,
)
from app.providers.base import Candle, PriceBasis, ProviderInstrument, Timeframe
from app.providers.yahoo import YahooProvider

router = APIRouter(prefix="/api/v1/market", tags=["market"])


@router.post("/sync/yfinance/daily", response_model=SyncResult)
def sync(request: Request, body: SyncRequest) -> SyncResult:
    database = request.app.state.database
    if not database.settings.yfinance_enabled:
        raise AppError("provider_disabled", "Enable YFINANCE_ENABLED in backend/.env.")
    return run_job(
        database, "sync", body.symbol, "yfinance", lambda: sync_daily(database, body)
    )


@router.get("/instruments/{instrument_id}/candles", response_model=list[Candle])
def candles(
    request: Request,
    instrument_id: int,
    start: datetime,
    end: datetime,
    limit: int = Query(default=1000, ge=1, le=10000),
    provider: str = "yfinance",
    timeframe: Timeframe = Timeframe.D1,
    price_basis: PriceBasis = PriceBasis.SPLIT_ADJUSTED,
    latest: bool = False,
) -> list[Candle]:
    return read_daily(
        request.app.state.database,
        instrument_id,
        start,
        end,
        limit,
        provider,
        timeframe,
        price_basis,
        latest,
    )


@router.post("/imports", response_model=ImportResult)
async def upload_import(
    request: Request,
    file: Annotated[UploadFile, File()],
    file_format: Literal["csv", "parquet"] = Form(...),
    mapping: str = Form(...),
) -> ImportResult:
    try:
        options = ImportMapping.model_validate_json(mapping)
    except (ValidationError, ValueError):
        raise AppError(
            "invalid_mapping",
            "Provide valid mapping JSON and an IANA source timezone.",
            422,
        ) from None
    try:
        content = await file.read(10 * 1024 * 1024 + 1)
    finally:
        await file.close()
    if len(content) > 10 * 1024 * 1024:
        raise AppError("import_too_large", "Import files must be at most 10 MiB.", 413)
    database = request.app.state.database
    return await run_in_threadpool(
        run_job,
        database,
        "import",
        options.symbol,
        options.source,
        lambda: import_candles(database, content, file_format, options),
    )


@router.get("/jobs")
def jobs(
    request: Request, limit: int = Query(default=20, ge=1, le=100)
) -> list[dict[str, object]]:
    return list_jobs(request.app.state.database, limit)


@router.get("/instruments/{instrument_id}/quality")
def quality(
    request: Request,
    instrument_id: int,
    provider: str,
    after: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=1000),
) -> list[dict[str, object]]:
    return list_quality(
        request.app.state.database, instrument_id, provider, after, limit
    )


@router.post("/sync/yfinance/incremental", response_model=SyncResult)
def incremental(request: Request, body: IncrementalSyncRequest) -> SyncResult:
    database = request.app.state.database
    if not database.settings.yfinance_enabled:
        raise AppError("provider_disabled", "Enable YFINANCE_ENABLED in backend/.env.")
    return run_job(
        database,
        "incremental",
        body.symbol,
        "yfinance",
        lambda: sync_incremental(
            database, body.symbol, body.end, body.timeframe, body.market
        ),
    )


@router.get("/providers/yfinance/search", response_model=list[ProviderInstrument])
async def search(
    request: Request,
    query: str = Query(min_length=1, max_length=64),
    market: Literal["US", "MY"] = "US",
) -> list[ProviderInstrument]:
    if not request.app.state.settings.yfinance_enabled:
        raise AppError("provider_disabled", "Enable YFINANCE_ENABLED in backend/.env.")
    return await YahooProvider(market).search(query)


@router.get("/series")
def series(request: Request) -> list[dict[str, object]]:
    return stored_series(request.app.state.database)


@router.get("/instruments/{instrument_id}/indicators")
def indicators(
    request: Request,
    instrument_id: int,
    start: datetime,
    end: datetime,
    provider: str = "yfinance",
    timeframe: Timeframe = Timeframe.D1,
    price_basis: PriceBasis = PriceBasis.SPLIT_ADJUSTED,
    period: int = Query(default=20, ge=2, le=500),
    fast: int = Query(default=12, ge=2, le=500),
    slow: int = Query(default=26, ge=2, le=500),
    signal: int = Query(default=9, ge=2, le=500),
    comparison_timeframe: Timeframe | None = None,
    ema_slope_lookback: int = Query(default=DEFAULT_SLOPE_LOOKBACK, ge=1, le=500),
    ema_distance_first: int = DEFAULT_DISTANCE_PAIR[0],
    ema_distance_second: int = DEFAULT_DISTANCE_PAIR[1],
    flip_max_bars: int = Query(default=30, ge=1, le=500),
    flip_strict: bool = False,
    flip_min_separation: float = Query(default=0, ge=0, le=100),
    flip_outcome_bars: int = Query(default=10, ge=1, le=500),
    flip_outcome_target: float = Query(default=2, ge=0, le=100),
) -> dict[str, object]:
    if start.utcoffset() is None or end.utcoffset() is None or start >= end:
        raise AppError("invalid_range", "Provide timezone-aware start < end.", 422)
    # Load all available earlier bars for reproducible warm-up across view ranges.
    history = read_daily(
        request.app.state.database,
        instrument_id,
        datetime(1970, 1, 1, tzinfo=UTC),
        end,
        10001,
        provider,
        timeframe,
        price_basis,
        False,
    )
    if len(history) > 10000:
        raise AppError(
            "indicator_history_limit", "Indicator history exceeds 10000 bars.", 422
        )
    closed = [c for c in history if c.is_closed]
    closes = [float(c.close) for c in closed]
    try:
        values = calculate(closed, period, fast, slow, signal)
        intelligence = calculate_ema_intelligence(
            closes,
            values,
            ema_slope_lookback,
            (ema_distance_first, ema_distance_second),
        )
    except ValueError:
        raise AppError(
            "invalid_indicator_input", "Indicator inputs failed validation.", 422
        ) from None
    swings = calculate_market_structure(closed)
    structure, pivots = analyze_structure(closed, swings)
    patterns = detect_patterns(closed, pivots, values)
    flip = calculate_flip(
        closes,
        intelligence,
        values,
        FlipRules(
            flip_max_bars,
            flip_strict,
            flip_min_separation,
            flip_outcome_bars,
            flip_outcome_target,
        ),
    )
    regimes = classify_regimes(closes, values["atr"], intelligence, flip, structure)
    higher_times: list[datetime] = []
    higher_alignment: dict[datetime, str | None] = {}
    if comparison_timeframe is not None:
        order = list(Timeframe)
        if order.index(comparison_timeframe) <= order.index(timeframe):
            raise AppError(
                "invalid_comparison_timeframe",
                "Select a higher comparison timeframe.",
                422,
            )
        higher = read_daily(
            request.app.state.database,
            instrument_id,
            datetime(1970, 1, 1, tzinfo=UTC),
            end,
            10001,
            provider,
            comparison_timeframe,
            price_basis,
            False,
        )
        if len(higher) > 10000:
            raise AppError(
                "indicator_history_limit", "Comparison history exceeds 10000 bars.", 422
            )
        higher_times = [c.open_time for c in higher]
        higher_closed = [c for c in higher if c.is_closed]
        try:
            higher_values = calculate(higher_closed, period, fast, slow, signal)
        except ValueError:
            raise AppError(
                "invalid_indicator_input", "Comparison series failed validation.", 422
            ) from None
        higher_points = calculate_ema_intelligence(
            [float(c.close) for c in higher_closed], higher_values
        )
        higher_alignment = {
            bar.open_time: value["alignment"]
            for bar, value in zip(higher_closed, higher_points, strict=True)
        }

    indexes = [i for i, candle in enumerate(closed) if candle.open_time >= start]
    first_index = indexes[0] if indexes else len(closed)
    comparison = align_higher_timeframe(
        [bar.open_time for bar in closed], higher_times, higher_alignment
    )

    return {
        "version": "1.0",
        "ema_intelligence_version": EMA_INTELLIGENCE_VERSION,
        "market_structure_version": MARKET_STRUCTURE_VERSION,
        "ema_flip_version": EMA_FLIP_VERSION,
        "pattern_version": "1.0",
        "regime_version": REGIME_VERSION,
        "comparison_timeframe": comparison_timeframe,
        "flip_statistics": {
            "start": start,
            "end": end,
            "outcome_bars": flip_outcome_bars,
            "target_percent": flip_outcome_target,
            **summarize_flip_outcomes(flip, first_index, flip_outcome_bars),
        },
        "period": period,
        "provider_id": provider,
        "timeframe": timeframe,
        "price_basis": price_basis,
        "warmup_truncated": False,
        "points": [
            {
                "open_time": closed[i].open_time,
                "ema_intelligence": intelligence[i],
                "confirmed_swings": swings[i],
                "structure": structure[i],
                "ema_flip": flip[i],
                "patterns": patterns[i],
                "regimes": regimes[i],
                "higher_alignment": comparison[i],
                **{name: output[i] for name, output in values.items()},
            }
            for i in indexes
        ],
    }


@router.post("/sync/yfinance/history", response_model=SyncResult)
def stock_history(request: Request, body: SyncRequest) -> SyncResult:
    return sync(request, body)


@router.get("/session")
def session(exchange: str = Query(max_length=16)) -> dict[str, object]:
    return stock_session(exchange, datetime.now(UTC))
