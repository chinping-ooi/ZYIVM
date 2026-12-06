from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from app.engine.market_structure import calculate_market_structure
from app.providers.base import Candle, PriceBasis, Timeframe


def bars(ranges: list[tuple[int, int]]) -> list[Candle]:
    return [
        Candle(
            instrument_id="1",
            provider_id="yfinance",
            timeframe=Timeframe.D1,
            price_basis=PriceBasis.SPLIT_ADJUSTED,
            open_time=datetime(2026, 1, 1, tzinfo=UTC) + timedelta(days=index * 3),
            open=Decimal(100),
            close=Decimal(100),
            high=Decimal(high),
            low=Decimal(low),
            is_closed=True,
        )
        for index, (high, low) in enumerate(ranges)
    ]


def test_structure_labels_are_emitted_at_confirmation_after_observed_bars():
    series = bars(
        [
            (101, 99),
            (102, 98),
            (108, 92),
            (102, 98),
            (101, 99),
            (109, 93),
            (102, 98),
            (101, 99),
            (106, 90),
            (102, 98),
            (101, 99),
        ]
    )
    events = calculate_market_structure(series)
    assert events[:4] == [[], [], [], []]
    assert [
        (i, [s["label"] for s in group]) for i, group in enumerate(events) if group
    ] == [
        (4, ["H", "L"]),
        (7, ["HH", "HL"]),
        (10, ["LH", "LL"]),
    ]
    assert events[4][0]["pivot_open_time"] == series[2].open_time
    assert events[7][1]["price"] == "93"
    for prefix in range(len(series)):
        assert calculate_market_structure(series[:prefix]) == events[:prefix]


def test_equal_neighbors_prevent_swings():
    assert calculate_market_structure(
        bars([(101, 99), (102, 98), (105, 95), (105, 95), (101, 99)])
    ) == [[], [], [], [], []]


def test_market_structure_rejects_open_and_mixed_series():
    series = bars([(101, 99)] * 5)
    with pytest.raises(ValueError, match="closed"):
        calculate_market_structure(
            [*series[:-1], series[-1].model_copy(update={"is_closed": False})]
        )
    with pytest.raises(ValueError, match="Mixed"):
        calculate_market_structure(
            [*series[:-1], series[-1].model_copy(update={"provider_id": "test"})]
        )
