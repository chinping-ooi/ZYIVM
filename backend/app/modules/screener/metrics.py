"""Latest-bar screen metrics from the shared indicator engine.

RSI and ATR use ``calculate``. Trend and EMA status use EMA Intelligence.
Volatility is ATR divided by close, in percent. Null warm-up stays null.
"""

from dataclasses import dataclass
from datetime import datetime
from math import isfinite
from typing import Literal

from app.engine.ema_intelligence import VERSION as EMA_INTELLIGENCE_VERSION
from app.engine.ema_intelligence import calculate_ema_intelligence
from app.engine.indicators import calculate
from app.modules.screener.schemas import ScreenFilters, ScreenRow
from app.providers.base import Candle

HISTORY_LIMIT = 10000
EMA_INTELLIGENCE = EMA_INTELLIGENCE_VERSION

TECHNICAL_RANGES = (
    ("close", "price_min", "price_max"),
    ("rsi", "rsi_min", "rsi_max"),
    ("volume", "volume_min", "volume_max"),
    ("volatility_percent", "volatility_min", "volatility_max"),
)
FUNDAMENTAL_RANGES = (
    ("market_cap", "market_cap_min", "market_cap_max"),
    ("pe", "pe_min", "pe_max"),
    ("pb", "pb_min", "pb_max"),
    ("ps", "ps_min", "ps_max"),
    ("revenue_growth_percent", "revenue_growth_min", "revenue_growth_max"),
    ("profit_margin_percent", "profit_margin_min", "profit_margin_max"),
    ("roe_percent", "roe_min", "roe_max"),
    ("debt_to_equity", "debt_to_equity_min", "debt_to_equity_max"),
)


@dataclass(frozen=True)
class TechnicalMetrics:
    status: Literal["ready", "history_limit", "no_closed_bar", "invalid"]
    as_of: datetime | None = None
    close: float | None = None
    volume: float | None = None
    rsi: float | None = None
    volatility_percent: float | None = None
    trend: Literal["bullish", "bearish", "mixed"] | None = None
    ema_status: tuple[str, ...] = ()
    missing: tuple[str, ...] = ()


def market_label(
    exchange: str, asset_class: str
) -> Literal["us_stock", "my_stock", "other"]:
    if asset_class == "stock" and exchange in {
        "XNAS",
        "XNYS",
        "XASE",
        "NASDAQ",
        "NYSE",
        "AMEX",
    }:
        return "us_stock"
    if asset_class == "stock" and exchange == "XKLS":
        return "my_stock"
    return "other"


def technical_metrics(candles: list[Candle], period: int) -> TechnicalMetrics:
    closed = [candle for candle in candles if candle.is_closed]
    if not closed:
        return TechnicalMetrics(status="no_closed_bar", missing=("closed_bar",))
    try:
        values = calculate(closed, period)
        closes = [float(candle.close) for candle in closed]
        intelligence = calculate_ema_intelligence(closes, values)
    except (ValueError, OverflowError):
        return TechnicalMetrics(status="invalid", missing=("indicators",))
    last = closed[-1]
    point = intelligence[-1]
    close = float(last.close)
    atr = values["atr"][-1]
    rsi = values["rsi"][-1]
    volume = None if last.volume is None else float(last.volume)
    if volume is not None and not isfinite(volume):
        return TechnicalMetrics(status="invalid", missing=("indicators",))
    volatility = atr / close * 100 if atr is not None and close > 0 else None
    flags: list[str] = []
    missing: list[str] = []
    distance = point["close_to_ema20_percent"]
    if distance is None:
        missing.append("ema20")
    elif distance > 0:
        flags.append("price_above_ema20")
    elif distance < 0:
        flags.append("price_below_ema20")
    if point["crossed_above"]:
        flags.append("crossed_above")
    if point["crossed_below"]:
        flags.append("crossed_below")
    if point["alignment"] is None:
        missing.append("trend")
    if rsi is None:
        missing.append("rsi")
    if volume is None:
        missing.append("volume")
    if volatility is None:
        missing.append("volatility")
    return TechnicalMetrics(
        status="ready",
        as_of=last.open_time,
        close=close,
        volume=volume,
        rsi=rsi,
        volatility_percent=volatility,
        trend=point["alignment"],
        ema_status=tuple(flags),
        missing=tuple(missing),
    )


def _out_of_range(value: float, low: float | None, high: float | None) -> bool:
    if low is not None and value < low:
        return True
    return high is not None and value > high


def classify_row(
    row: ScreenRow, filters: ScreenFilters
) -> Literal["match", "incomplete", "excluded"]:
    if row.status != "ready":
        return "incomplete"
    failures: list[str] = []
    gaps: list[str] = []
    if filters.trend is not None:
        if row.trend is None:
            gaps.append("trend")
        elif row.trend != filters.trend:
            failures.append("trend")
    if filters.ema_status is not None:
        price_state = filters.ema_status in {
            "price_above_ema20",
            "price_below_ema20",
        }
        if price_state and "ema20" in row.missing:
            gaps.append("ema20")
        elif filters.ema_status not in row.ema_status:
            failures.append("ema_status")
    for field, low_name, high_name in TECHNICAL_RANGES:
        low = getattr(filters, low_name)
        high = getattr(filters, high_name)
        if low is None and high is None:
            continue
        value = getattr(row, field)
        if value is None:
            gaps.append(field)
        elif _out_of_range(value, low, high):
            failures.append(field)
    for key, low_name, high_name in FUNDAMENTAL_RANGES:
        low = getattr(filters, low_name)
        high = getattr(filters, high_name)
        if low is None and high is None:
            continue
        if row.fundamental_status != "matched":
            gaps.append("fundamentals")
            break
        amount = row.fundamental_metrics.get(key)
        if amount is None:
            gaps.append(key)
        elif _out_of_range(amount, low, high):
            failures.append(key)
    if failures:
        return "excluded"
    if gaps:
        return "incomplete"
    return "match"


def sort_rows(rows: list[ScreenRow], sort: str, descending: bool) -> list[ScreenRow]:
    if sort == "symbol":
        return sorted(
            rows,
            key=lambda row: (row.symbol.lower(), row.provider_id, row.price_basis),
            reverse=descending,
        )

    def value(row: ScreenRow) -> float | datetime | None:
        if sort == "close":
            return row.close
        if sort == "rsi":
            return row.rsi
        if sort == "volume":
            return row.volume
        if sort == "volatility":
            return row.volatility_percent
        return row.as_of

    present = [row for row in rows if value(row) is not None]
    absent = [row for row in rows if value(row) is None]

    def present_key(row: ScreenRow) -> float | datetime:
        current = value(row)
        assert current is not None
        return current

    present.sort(key=present_key, reverse=descending)
    absent.sort(key=lambda row: row.symbol.lower())
    return present + absent
