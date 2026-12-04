from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from app.providers.base import Candle


def candle(**overrides: object) -> Candle:
    values: dict[str, object] = {
        "instrument_id": "US:AAPL",
        "provider_id": "test_fixture",
        "timeframe": "1D",
        "price_basis": "raw",
        "open_time": datetime(2025, 1, 2, 14, 30, tzinfo=UTC),
        "open": "100",
        "high": "105",
        "low": "98",
        "close": "103",
        "volume": None,
        "is_closed": True,
    }
    return Candle.model_validate(values | overrides)


def test_nullable_volume_and_explicit_provenance() -> None:
    result = candle()
    assert result.volume is None
    assert result.provider_id == "test_fixture"
    assert result.price_basis == "raw"


@pytest.mark.parametrize(
    "overrides",
    [
        {"high": "99"},
        {"low": "104"},
        {"volume": "-1"},
        {"open_time": datetime(2025, 1, 2)},
        {"close": "NaN"},
        {"high": "Infinity"},
        {"price_basis": "unknown"},
        {"timeframe": "3m"},
    ],
)
def test_invalid_market_data_rejected(overrides: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        candle(**overrides)
