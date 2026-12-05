import asyncio
import calendar as month_calendar
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from math import isfinite
from zoneinfo import ZoneInfo

import exchange_calendars as calendars
import pandas as pd
import yfinance

from app.common.errors import AppError
from app.engine.aggregation import aggregate_stock_hours, session_segments
from app.providers.base import (
    Candle,
    DataProvider,
    PriceBasis,
    ProviderInstrument,
    Timeframe,
)

US_EXCHANGES = {
    "NMS": "XNAS",
    "NGM": "XNAS",
    "NCM": "XNAS",
    "NYQ": "XNYS",
    "ASE": "XASE",
}


def check_yahoo_history() -> bool:
    """Verify Yahoo access with a small US-stock history request."""
    history = yfinance.Ticker("AAPL").history(
        period="5d",
        interval="1d",
        prepost=False,
        auto_adjust=False,
        actions=False,
        timeout=5,
    )
    if history.empty or "Close" not in history.columns:
        return False
    return any(isfinite(close) and close > 0 for close in history["Close"].dropna())


NATIVE_INTERVALS = {
    Timeframe.M1: "1m",
    Timeframe.M5: "5m",
    Timeframe.M15: "15m",
    Timeframe.M30: "30m",
    Timeframe.H1: "60m",
    Timeframe.D1: "1d",
    Timeframe.W1: "1wk",
    Timeframe.MN1: "1mo",
}
INTERVAL_MINUTES = {
    Timeframe.M1: 1,
    Timeframe.M5: 5,
    Timeframe.M15: 15,
    Timeframe.M30: 30,
    Timeframe.H1: 60,
}


def history_base_timeframe(timeframe: Timeframe, market: str) -> Timeframe:
    if market == "MY" and timeframe in {Timeframe.H1, Timeframe.H2, Timeframe.H4}:
        return Timeframe.M30
    if timeframe in {Timeframe.H2, Timeframe.H4}:
        return Timeframe.H1
    return timeframe


def fetch_us_daily(
    symbol: str, start: date, end: date
) -> tuple[ProviderInstrument, list[Candle]]:
    return fetch_stock_history(symbol, start, end)


def fetch_stock_history(
    symbol: str,
    start: date,
    end: date,
    timeframe: Timeframe = Timeframe.D1,
    market: str = "US",
) -> tuple[ProviderInstrument, list[Candle]]:
    """Yahoo OHLC is split-adjusted. Adj Close includes dividend adjustments."""
    if market not in {"US", "MY"}:
        raise AppError("unsupported_market", "Select US or MY stocks.", 422)
    base_timeframe = history_base_timeframe(timeframe, market)
    ticker = yfinance.Ticker(symbol)
    try:
        frame = ticker.history(
            start=start.isoformat(),
            end=end.isoformat(),
            interval=NATIVE_INTERVALS[base_timeframe],
            auto_adjust=False,
            back_adjust=False,
            prepost=False,
            actions=True,
            repair=False,
            keepna=True,
            timeout=8,
        )
        metadata = ticker.get_history_metadata()
    except Exception:
        raise AppError("yahoo_unavailable", "Yahoo history request failed.") from None
    mapping = US_EXCHANGES if market == "US" else {"KLS": "XKLS"}
    currency = "USD" if market == "US" else "MYR"
    timezone = "America/New_York" if market == "US" else "Asia/Kuala_Lumpur"
    exchange = mapping.get(str(metadata.get("exchangeName", "")))
    if (
        metadata.get("instrumentType") != "EQUITY"
        or metadata.get("currency") != currency
        or metadata.get("exchangeTimezoneName") != timezone
        or exchange is None
    ):
        raise AppError(
            "unsupported_instrument",
            "Expected a supported US equity."
            if market == "US"
            else "Expected a supported Malaysia equity.",
            422,
        )
    instrument = ProviderInstrument(
        instrument_id=f"{exchange}:{symbol}",
        provider_symbol=symbol,
        name=metadata.get("longName") or metadata.get("shortName") or symbol,
        exchange=exchange,
        currency=currency,
        timezone=timezone,
    )
    if frame.empty:
        raise AppError(
            "yahoo_empty", "Yahoo returned no daily candles for this range.", 422
        )
    candles = []
    now = datetime.now(UTC)
    calendar = calendars.get_calendar(
        exchange, start=start - timedelta(days=7), end=end + timedelta(days=40)
    )
    try:
        for timestamp, row in frame.iterrows():
            if not isinstance(timestamp, pd.Timestamp):
                raise ValueError("Invalid timestamp")
            stamp = timestamp.to_pydatetime()
            if stamp.utcoffset() is None:
                raise ValueError("Missing exchange timezone")
            day = stamp.astimezone(ZoneInfo(timezone)).date()
            if base_timeframe in INTERVAL_MINUTES:
                segment = next(
                    (
                        (a, b)
                        for a, b in session_segments(calendar, day)
                        if a <= stamp < b
                    ),
                    None,
                )
                if segment is None:
                    if all(
                        pd.isna(row[key]) for key in ("Open", "High", "Low", "Close")
                    ) and (
                        str(row["Volume"]) in {"nan", "<NA>", "None", "NaT", "0", "0.0"}
                    ):
                        continue
                    raise ValueError("Intraday bar outside regular session")
                closing = min(
                    stamp + timedelta(minutes=INTERVAL_MINUTES[base_timeframe]),
                    segment[1],
                )
            else:
                if base_timeframe == Timeframe.D1:
                    closing = calendar.session_close(day).to_pydatetime()
                else:
                    period_end = (
                        day + timedelta(days=7 - day.weekday())
                        if base_timeframe == Timeframe.W1
                        else day.replace(
                            day=month_calendar.monthrange(day.year, day.month)[1]
                        )
                        + timedelta(days=1)
                    )
                    sessions = calendar.sessions_in_range(
                        day, period_end - timedelta(days=1)
                    )
                    if len(sessions) == 0:
                        raise ValueError("No exchange session in candle period")
                    last_session = sessions[-1]
                    if not isinstance(last_session, pd.Timestamp):
                        raise ValueError("Invalid session label")
                    closing = calendar.session_close(last_session).to_pydatetime()
            if closing > now:
                continue
            candles.append(
                Candle(
                    instrument_id=instrument.instrument_id,
                    provider_id="yfinance",
                    timeframe=base_timeframe,
                    price_basis=PriceBasis.SPLIT_ADJUSTED,
                    open_time=stamp,
                    open=Decimal(str(row["Open"])),
                    high=Decimal(str(row["High"])),
                    low=Decimal(str(row["Low"])),
                    close=Decimal(str(row["Close"])),
                    volume=None
                    if str(row["Volume"]) == "nan"
                    else Decimal(str(row["Volume"])),
                    is_closed=True,
                )
            )
    except (ValueError, TypeError, KeyError, ArithmeticError):
        raise AppError(
            "yahoo_invalid_data", "Yahoo returned invalid candle data.", 422
        ) from None
    if base_timeframe != timeframe:
        try:
            candles = aggregate_stock_hours(candles, exchange, timeframe, now)
        except ValueError:
            raise AppError(
                "incomplete_aggregation",
                "Source H1 history failed session-aligned aggregation.",
                422,
            ) from None
    return instrument, candles


class YahooProvider(DataProvider):
    provider_id = "yfinance"

    def __init__(self, market: str = "US") -> None:
        if market not in {"US", "MY"}:
            raise AppError("unsupported_market", "Select US or MY stocks.", 422)
        self.market = market

    async def search(self, query: str) -> list[ProviderInstrument]:
        def lookup() -> list[ProviderInstrument]:
            try:
                quotes = yfinance.Search(
                    query,
                    max_results=5,
                    news_count=0,
                    lists_count=0,
                    recommended=0,
                    timeout=8,
                ).quotes
            except Exception:
                raise AppError(
                    "yahoo_unavailable", "Yahoo symbol search failed."
                ) from None
            instruments = []
            for quote in quotes:
                mapping = US_EXCHANGES if self.market == "US" else {"KLS": "XKLS"}
                exchange = mapping.get(str(quote.get("exchange", "")))
                if exchange is None or quote.get("quoteType") != "EQUITY":
                    continue
                symbol = quote.get("symbol")
                if not isinstance(symbol, str):
                    continue
                instruments.append(
                    ProviderInstrument(
                        instrument_id=f"{exchange}:{symbol}",
                        provider_symbol=symbol,
                        exchange=exchange,
                        currency="MYR" if self.market == "MY" else "USD",
                        timezone="Asia/Kuala_Lumpur"
                        if self.market == "MY"
                        else "America/New_York",
                        name=quote.get("longname") or quote.get("shortname") or symbol,
                    )
                )
            return instruments

        return await asyncio.to_thread(lookup)

    async def history(
        self,
        instrument: ProviderInstrument,
        timeframe: Timeframe,
        start: datetime,
        end: datetime,
        price_basis: PriceBasis,
    ) -> list[Candle]:
        if price_basis != PriceBasis.SPLIT_ADJUSTED:
            raise AppError(
                "unsupported_series",
                "Yahoo adapter supports split-adjusted stock history only.",
                422,
            )
        if start.utcoffset() is None or end.utcoffset() is None or start >= end:
            raise AppError("invalid_range", "Provide timezone-aware start < end.", 422)
        market = "MY" if instrument.exchange == "XKLS" else "US"
        timezone = ZoneInfo(
            "Asia/Kuala_Lumpur" if market == "MY" else "America/New_York"
        )
        resolved, candles = await asyncio.to_thread(
            fetch_stock_history,
            instrument.provider_symbol,
            start.astimezone(timezone).date(),
            end.astimezone(timezone).date() + timedelta(days=1),
            timeframe,
            market,
        )
        if (
            resolved.exchange != instrument.exchange
            or resolved.currency != instrument.currency
        ):
            raise AppError(
                "mapping_mismatch",
                "Yahoo instrument metadata differs from mapping.",
                422,
            )
        return [
            candle.model_copy(update={"instrument_id": instrument.instrument_id})
            for candle in candles
            if start <= candle.open_time < end
        ]
