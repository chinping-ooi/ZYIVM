from datetime import UTC, date, datetime, timedelta

import exchange_calendars as calendars

from app.providers.base import Candle


def daily_session_issues(
    candles: list[Candle], exchange: str, start: date, end: date
) -> list[str]:
    if not candles:
        return ["No closed daily candles were returned."]
    try:
        calendar = calendars.get_calendar(exchange, start=start, end=end)
        actual = {c.open_time.astimezone(calendar.tz).date() for c in candles}
        if len(actual) != len(candles):
            return ["Duplicate daily session timestamps returned by provider."]
        expected = {
            stamp.date()
            for stamp in calendar.sessions_in_range(start, end - timedelta(days=1))
            if calendar.session_close(stamp).to_pydatetime() <= datetime.now(UTC)
        }
    except (ValueError, KeyError):
        return ["Exchange calendar could not validate this date range."]
    issues = []
    missing = sorted(expected - actual)
    unexpected = sorted(actual - expected)
    if missing:
        issues.append(
            f"{len(missing)} expected sessions absent, "
            f"including {missing[0].isoformat()}. "
            "Listing dates, trading suspensions or provider gaps require review."
        )
    if unexpected:
        issues.append(f"{len(unexpected)} candles fall outside exchange sessions.")
    return issues
