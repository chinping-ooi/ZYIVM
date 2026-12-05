from datetime import date
from decimal import Decimal
from unittest.mock import Mock

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.common.errors import AppError
from app.providers.base import PriceBasis, Timeframe
from app.providers.yahoo import fetch_us_daily


def test_yahoo_daily_preserves_ohlc_basis_and_utc(monkeypatch: pytest.MonkeyPatch):
    history = Mock(
        return_value=pd.DataFrame(
            {
                "Open": [100],
                "High": [110],
                "Low": [95],
                "Close": [105],
                "Adj Close": [90],
                "Volume": [1000],
            },
            index=pd.DatetimeIndex(["2020-08-27"], tz="America/New_York"),
        )
    )
    ticker = Mock(
        history=history,
        get_history_metadata=Mock(
            return_value={
                "exchangeName": "NMS",
                "instrumentType": "EQUITY",
                "currency": "USD",
                "exchangeTimezoneName": "America/New_York",
            }
        ),
    )
    monkeypatch.setattr(
        "app.providers.yahoo.yfinance.Ticker", Mock(return_value=ticker)
    )
    instrument, candles = fetch_us_daily("AAPL", date(2020, 8, 27), date(2020, 8, 28))
    assert instrument.exchange == "XNAS"
    assert candles[0].close == 105
    assert candles[0].open_time.hour == 4
    assert history.call_args.kwargs["auto_adjust"] is False
    assert history.call_args.kwargs["prepost"] is False
    ticker.get_history_metadata.return_value["currency"] = "MYR"
    with pytest.raises(AppError, match="supported US equity"):
        fetch_us_daily("AAPL", date(2020, 8, 27), date(2020, 8, 28))


def test_market_disabled_and_invalid_ranges(client: TestClient):
    response = client.post(
        "/api/v1/market/sync/yfinance/daily",
        json={
            "symbol": "AAPL",
            "start": "2020-08-27",
            "end": "2020-09-02",
        },
    )
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "provider_disabled"
    response = client.get(
        "/api/v1/market/instruments/1/candles",
        params={
            "start": "2020-08-27T00:00:00",
            "end": "2020-09-02T00:00:00",
        },
    )
    assert response.status_code == 422


@pytest.mark.parametrize("file_format", ["csv", "parquet"])
def test_import_timezone_validation_duplicates_and_counts(file_format: str):
    from io import BytesIO

    from app.modules.market.imports import parse_import
    from app.modules.market.schemas import ImportMapping

    frame = pd.DataFrame(
        {
            "timestamp": [
                "2020-08-27 00:00:00",
                "2020-08-27 00:00:00",
                "bad",
                "2020-08-28 00:00:00",
            ],
            "open": [100, 100, 100, 100],
            "high": [110, 110, 110, 90],
            "low": [95, 95, 95, 95],
            "close": [105, 105, 105, 105],
            "volume": [1000, 1000, 1000, 1000],
        }
    )
    output = BytesIO()
    if file_format == "csv":
        output.write(frame.to_csv(index=False).encode())
    else:
        frame.to_parquet(output, index=False)
    mapping = ImportMapping(
        source="import:vendor",
        symbol="AAPL",
        exchange="XNAS",
        timeframe=Timeframe.D1,
        price_basis=PriceBasis.SPLIT_ADJUSTED,
        source_timezone="America/New_York",
        is_closed=True,
    )
    candles, received, failed, duplicates, issues = parse_import(
        output.getvalue(), file_format, mapping
    )
    assert (received, len(candles), failed, duplicates) == (4, 1, 2, 1)
    assert candles[0].open_time.hour == 4
    assert candles[0].provider_id == "import:vendor"
    assert len(issues) == 2


def test_import_requires_explicit_timezone_and_source_isolation(client: TestClient):
    import json

    mapping = {
        "source": "yfinance",
        "symbol": "AAPL",
        "exchange": "XNAS",
        "timeframe": "1D",
        "price_basis": "split_adjusted",
        "is_closed": True,
    }
    response = client.post(
        "/api/v1/market/imports",
        data={"file_format": "csv", "mapping": json.dumps(mapping)},
        files={"file": ("candles.csv", b"timestamp,open,high,low,close,volume\n")},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_mapping"


def test_yahoo_incomplete_refresh_aborts_before_writing(
    monkeypatch: pytest.MonkeyPatch,
):
    from datetime import UTC, datetime
    from unittest.mock import MagicMock

    from app.modules.market.schemas import SyncRequest
    from app.modules.market.service import sync_daily

    database = MagicMock()
    connection = database.engine.begin.return_value.__enter__.return_value
    stamp = datetime(2020, 8, 27, 4, tzinfo=UTC)
    connection.execute.return_value.one.return_value = (stamp, stamp)
    connection.scalars.return_value = [stamp]
    monkeypatch.setattr(
        "app.modules.market.service.fetch_us_daily", Mock(return_value=(Mock(), []))
    )
    persist = Mock()
    monkeypatch.setattr("app.modules.market.service.persist_candles", persist)
    with pytest.raises(AppError, match="omitted previously stored"):
        sync_daily(
            database,
            SyncRequest(
                symbol="AAPL",
                start=date(2020, 9, 1),
                end=date(2020, 9, 3),
            ),
        )
    persist.assert_not_called()


def test_daily_calendar_holidays_and_missing_sessions():
    from datetime import UTC, datetime

    from app.modules.market.quality import daily_session_issues
    from app.providers.base import Candle

    candle = Candle(
        instrument_id="XNAS:AAPL",
        provider_id="yfinance",
        timeframe=Timeframe.D1,
        price_basis=PriceBasis.SPLIT_ADJUSTED,
        open_time=datetime(2020, 7, 2, 4, tzinfo=UTC),
        open=Decimal(100),
        high=Decimal(110),
        low=Decimal(95),
        close=Decimal(105),
        volume=Decimal(10),
        is_closed=True,
    )
    # July 3 is the Independence Day holiday and July 4/5 are a weekend.
    assert (
        daily_session_issues([candle], "XNAS", date(2020, 7, 2), date(2020, 7, 6)) == []
    )
    issues = daily_session_issues([candle], "XNAS", date(2020, 7, 1), date(2020, 7, 6))
    assert len(issues) == 1
    assert "2020-07-01" in issues[0]


def test_incremental_uses_saved_watermark(monkeypatch: pytest.MonkeyPatch):
    from datetime import UTC, datetime
    from unittest.mock import MagicMock

    from app.modules.market.service import sync_incremental

    database = MagicMock()
    database.engine.connect.return_value.__enter__.return_value.scalar.return_value = (
        datetime(2020, 9, 2, 4, tzinfo=UTC)
    )
    sync = Mock(return_value=Mock())
    monkeypatch.setattr("app.modules.market.service.sync_daily", sync)
    sync_incremental(database, "AAPL", date(2020, 9, 4))
    assert sync.call_args.args[1].start == date(2020, 9, 2)
    assert sync.call_args.args[1].end == date(2020, 9, 4)


def test_shared_yahoo_adapter_rejects_unsupported_series():
    import asyncio
    from datetime import UTC, datetime

    from app.providers.base import ProviderInstrument
    from app.providers.yahoo import YahooProvider

    instrument = ProviderInstrument(
        instrument_id="1",
        provider_symbol="AAPL",
        name="Apple",
        exchange="XNAS",
        currency="USD",
    )
    with pytest.raises(AppError, match="split-adjusted stock history"):
        asyncio.run(
            YahooProvider().history(
                instrument,
                Timeframe.H1,
                datetime(2020, 1, 1, tzinfo=UTC),
                datetime(2020, 1, 2, tzinfo=UTC),
                PriceBasis.RAW,
            )
        )
