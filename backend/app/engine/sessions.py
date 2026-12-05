"""Scheduled stock session state, derived locally without quote/provider requests."""

from datetime import UTC, datetime, timedelta

import exchange_calendars as calendars

from app.engine.aggregation import session_segments

SUPPORTED_EXCHANGES = {"XNAS", "XNYS", "XASE", "XKLS"}


def stock_session(exchange: str, now: datetime) -> dict[str, object]:
    if now.utcoffset() is None:
        raise ValueError("As-of timestamp must be timezone-aware")
    now = now.astimezone(UTC)
    result: dict[str, object] = {
        "exchange": exchange,
        "state": "unavailable",
        "as_of": now,
        "next_transition": None,
        "timezone": None,
        "source": "exchange_calendars",
        "scheduled_only": True,
    }
    if exchange not in SUPPORTED_EXCHANGES:
        return result
    try:
        calendar = calendars.get_calendar(
            exchange,
            start=now.date() - timedelta(days=2),
            end=now.date() + timedelta(days=15),
        )
        day = now.astimezone(calendar.tz).date()
        segments = session_segments(calendar, day) if calendar.is_session(day) else []
        state = "closed"
        if any(a <= now < b for a, b in segments):
            state = "open"
        elif segments and segments[0][0] <= now < segments[-1][1]:
            state = "break"
        transitions = [edge for segment in segments for edge in segment if edge > now]
        if not transitions:
            for offset in range(1, 15):
                next_day = day + timedelta(days=offset)
                if calendar.is_session(next_day):
                    transitions = [session_segments(calendar, next_day)[0][0]]
                    break
        result.update(
            state=state,
            timezone=str(calendar.tz),
            next_transition=min(transitions) if transitions else None,
        )
    except (ValueError, KeyError, IndexError):
        # Unsupported/out-of-calendar dates never imply an open market.
        return result
    return result
