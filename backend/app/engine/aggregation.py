"""Stock aggregation v1.0: UTC candles grouped from exchange session opens.

H1/H2/H4 use closed H1 or M30 bars. Each continuous segment resets the
bucket anchor, including a lunch break. Early closes cap the final bucket.
Missing base inputs fail validation. Open buckets are omitted. No timezone display
setting is an input, and no bars are synthesized for nontrading periods.
"""

from datetime import UTC, datetime, time, timedelta
from decimal import Decimal

import exchange_calendars as calendars
import pandas as pd

from app.providers.base import Candle, Timeframe


def session_segments(calendar, day) -> list[tuple[datetime, datetime]]:
    opening = calendar.session_open(day).to_pydatetime()
    closing = calendar.session_close(day).to_pydatetime()
    break_start = calendar.session_break_start(day)
    break_end = calendar.session_break_end(day)
    if calendar.name == "XKLS":
        # The packaged calendar omits Bursa's intraday break.
        # BNM market conventions specify 09:00-12:30 and 14:30-17:00.
        # https://financialmarkets.bnm.gov.my/market-convention
        label = opening.astimezone(calendar.tz).date()
        midday = datetime.combine(label, time(12, 30), calendar.tz).astimezone(UTC)
        afternoon = datetime.combine(label, time(14, 30), calendar.tz).astimezone(UTC)
        segments = []
        if opening < midday:
            segments.append((opening, min(closing, midday)))
        if closing > afternoon:
            segments.append((max(opening, afternoon), closing))
        return segments
    if pd.isna(break_start) or pd.isna(break_end):
        return [(opening, closing)]
    return [
        (opening, break_start.to_pydatetime()),
        (break_end.to_pydatetime(), closing),
    ]


def aggregate_stock_hours(
    candles: list[Candle], exchange: str, timeframe: Timeframe, now: datetime
) -> list[Candle]:
    if now.utcoffset() is None:
        raise ValueError("As-of timestamp must be timezone-aware")
    if timeframe not in {Timeframe.H1, Timeframe.H2, Timeframe.H4}:
        raise ValueError("Expected 1H, 2H or 4H")
    if not candles:
        return []
    calendar = calendars.get_calendar(
        exchange,
        start=candles[0].open_time.date() - timedelta(days=2),
        end=candles[-1].open_time.date() + timedelta(days=2),
    )
    hours = {Timeframe.H1: 1, Timeframe.H2: 2, Timeframe.H4: 4}[timeframe]
    base = candles[0].timeframe
    if base not in {Timeframe.M30, Timeframe.H1}:
        raise ValueError("Expected M30 or H1 inputs")
    step = 30 if base == Timeframe.M30 else 60
    groups: dict[datetime, tuple[datetime, list[Candle]]] = {}
    identity = (
        candles[0].instrument_id,
        candles[0].provider_id,
        candles[0].price_basis,
    )
    previous = None
    for candle in candles:
        if (
            (candle.instrument_id, candle.provider_id, candle.price_basis) != identity
            or candle.timeframe != base
            or not candle.is_closed
            or (previous is not None and candle.open_time <= previous)
        ):
            raise ValueError("Expected ordered closed base input from one series")
        previous = candle.open_time
        day = candle.open_time.astimezone(calendar.tz).date()
        if not calendar.is_session(day):
            raise ValueError("Candle outside exchange sessions")
        segment = next(
            (
                (a, b)
                for a, b in session_segments(calendar, day)
                if a <= candle.open_time < b
            ),
            None,
        )
        if segment is None:
            raise ValueError("Candle outside exchange hours")
        opening, closing = segment
        offset = (candle.open_time - opening).total_seconds()
        if offset % (step * 60) != 0:
            raise ValueError("Base timestamp is not aligned to session open")
        start = opening + timedelta(hours=int(offset // (hours * 3600)) * hours)
        end = min(start + timedelta(hours=hours), closing)
        if start not in groups:
            groups[start] = (end, [])
        groups[start][1].append(candle)
    output = []
    for start, (end, bars) in groups.items():
        if end > now.astimezone(UTC):
            continue
        expected = set()
        point = start
        while point < end:
            expected.add(point)
            point += timedelta(minutes=step)
        if {bar.open_time for bar in bars} != expected:
            raise ValueError("Missing base candles in a closed bucket")
        output.append(
            Candle(
                instrument_id=bars[0].instrument_id,
                provider_id=bars[0].provider_id,
                timeframe=timeframe,
                price_basis=bars[0].price_basis,
                open_time=start,
                open=bars[0].open,
                high=max(bar.high for bar in bars),
                low=min(bar.low for bar in bars),
                close=bars[-1].close,
                volume=None
                if any(bar.volume is None for bar in bars)
                else sum(
                    (bar.volume for bar in bars if bar.volume is not None), Decimal(0)
                ),
                is_closed=True,
            )
        )
    return output
