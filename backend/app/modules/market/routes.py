from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, Query, Request, UploadFile
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from app.common.errors import AppError
from app.engine.ema_intelligence import VERSION as EMA_INTELLIGENCE_VERSION
from app.engine.ema_intelligence import calculate_ema_intelligence
from app.engine.indicators import calculate
from app.engine.sessions import stock_session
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
    try:
        values = calculate(closed, period, fast, slow, signal)
    except ValueError:
        raise AppError(
            "invalid_indicator_input", "Indicator inputs failed validation.", 422
        ) from None
    intelligence = calculate_ema_intelligence([float(c.close) for c in closed], values)
    indexes = [i for i, candle in enumerate(closed) if candle.open_time >= start]
    return {
        "version": "1.0",
        "ema_intelligence_version": EMA_INTELLIGENCE_VERSION,
        "period": period,
        "provider_id": provider,
        "timeframe": timeframe,
        "price_basis": price_basis,
        "warmup_truncated": False,
        "points": [
            {
                "open_time": closed[i].open_time,
                "ema_intelligence": intelligence[i],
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
