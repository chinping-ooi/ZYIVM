from datetime import UTC, datetime, time, timedelta

from fastapi import APIRouter, Request

from app.common.errors import AppError
from app.modules.backtesting.engine import run_backtest
from app.modules.backtesting.schemas import BacktestRequest
from app.modules.market.service import read_daily

router = APIRouter(prefix="/api/v1/backtesting", tags=["backtesting"])


@router.post("/runs")
def simulate(request: Request, config: BacktestRequest) -> dict[str, object]:
    candles = read_daily(
        request.app.state.database,
        config.instrument_id,
        datetime(1970, 1, 1, tzinfo=UTC),
        datetime.combine(config.end + timedelta(days=1), time.min, UTC),
        10001,
        config.provider_id,
        config.timeframe,
        config.price_basis,
    )
    if len(candles) > 10000:
        raise AppError(
            "backtest_history_limit", "Backtest input exceeds 10000 stored bars.", 422
        )
    try:
        return run_backtest([bar for bar in candles if bar.is_closed], config)
    except (ValueError, OverflowError) as error:
        raise AppError("invalid_backtest_input", str(error), 422) from None
