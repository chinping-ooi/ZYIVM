from datetime import UTC, datetime
from decimal import Decimal

import pytest

from app.engine.aggregation import aggregate_stock_hours
from app.providers.base import Candle, PriceBasis, Timeframe


def hourly(stamps: list[str]) -> list[Candle]:
    return [
        Candle(
            instrument_id="1",
            provider_id="yfinance",
            timeframe=Timeframe.H1,
            price_basis=PriceBasis.SPLIT_ADJUSTED,
            open_time=datetime.fromisoformat(stamp),
            open=Decimal(10 + i),
            high=Decimal(12 + i),
            low=Decimal(9 + i),
            close=Decimal(11 + i),
            volume=Decimal(100),
            is_closed=True,
        )
        for i, stamp in enumerate(stamps)
    ]


def test_us_early_close_caps_final_bucket_and_omits_open_bucket():
    # Thanksgiving Friday 2026 closes at 13:00 New York.
    rows = hourly(
        [
            "2026-11-27T14:30:00Z",
            "2026-11-27T15:30:00Z",
            "2026-11-27T16:30:00Z",
            "2026-11-27T17:30:00Z",
        ]
    )
    result = aggregate_stock_hours(
        rows, "XNAS", Timeframe.H2, datetime(2026, 11, 27, 19, tzinfo=UTC)
    )
    assert len(result) == 2
    assert result[0].open_time == rows[0].open_time
    assert (result[0].open, result[0].close, result[0].volume) == (10, 12, 200)
    assert result[1].open_time == rows[2].open_time
    pending = aggregate_stock_hours(
        rows, "XNAS", Timeframe.H2, datetime(2026, 11, 27, 17, 59, tzinfo=UTC)
    )
    assert len(pending) == 1


def test_bursa_lunch_resets_aggregation_anchor():
    rows = hourly(
        [
            "2026-11-30T01:00:00Z",
            "2026-11-30T02:00:00Z",
            "2026-11-30T03:00:00Z",
            "2026-11-30T04:00:00Z",
            "2026-11-30T06:30:00Z",
            "2026-11-30T07:30:00Z",
            "2026-11-30T08:30:00Z",
        ]
    )
    result = aggregate_stock_hours(
        rows, "XKLS", Timeframe.H4, datetime(2026, 11, 30, 10, tzinfo=UTC)
    )
    assert len(result) == 2
    assert result[0].volume == 400 and result[1].volume == 300
    assert result[1].open_time == datetime(2026, 11, 30, 6, 30, tzinfo=UTC)


def test_us_dst_and_missing_base_bar():
    winter = hourly(["2026-11-30T14:30:00Z", "2026-11-30T15:30:00Z"])
    summer = hourly(["2026-07-01T13:30:00Z", "2026-07-01T14:30:00Z"])
    now = datetime(2026, 12, 1, tzinfo=UTC)
    assert (
        aggregate_stock_hours(winter, "XNAS", Timeframe.H2, now)[0].open_time.hour == 14
    )
    assert (
        aggregate_stock_hours(summer, "XNAS", Timeframe.H2, now)[0].open_time.hour == 13
    )
    with pytest.raises(ValueError, match="Missing"):
        aggregate_stock_hours(winter[:1], "XNAS", Timeframe.H2, now)


def test_bursa_30_minute_base_preserves_half_hour_session_tail():
    stamps = [
        f"2026-11-30T{hour:02}:{minute:02}:00Z"
        for hour, minute in [
            (1, 0),
            (1, 30),
            (2, 0),
            (2, 30),
            (3, 0),
            (3, 30),
            (4, 0),
            (6, 30),
            (7, 0),
            (7, 30),
            (8, 0),
            (8, 30),
        ]
    ]
    rows = [
        row.model_copy(update={"timeframe": Timeframe.M30}) for row in hourly(stamps)
    ]
    result = aggregate_stock_hours(
        rows, "XKLS", Timeframe.H1, datetime(2026, 11, 30, 10, tzinfo=UTC)
    )
    assert [bar.volume for bar in result] == [200, 200, 200, 100, 200, 200, 100]
    assert result[4].open_time == datetime(2026, 11, 30, 6, 30, tzinfo=UTC)
