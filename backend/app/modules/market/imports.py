from datetime import UTC, datetime
from decimal import Decimal
from io import BytesIO

import pandas as pd
import pyarrow.parquet as pq

from app.common.errors import AppError
from app.core.database import Database
from app.modules.market.schemas import ImportMapping, ImportResult
from app.modules.market.service import persist_candles
from app.providers.base import Candle, ProviderInstrument


def parse_import(
    content: bytes, file_format: str, mapping: ImportMapping
) -> tuple[list[Candle], int, int, int, list[str]]:
    try:
        if file_format == "csv":
            frame = pd.read_csv(
                BytesIO(content), dtype=str, keep_default_na=False, nrows=100001
            )
        else:
            metadata = pq.ParquetFile(BytesIO(content)).metadata
            if (
                metadata.num_rows > 100000
                or sum(
                    metadata.row_group(i).total_byte_size
                    for i in range(metadata.num_row_groups)
                )
                > 100 * 1024 * 1024
            ):
                raise AppError(
                    "import_too_large", "Parquet exceeds decoded import limits.", 413
                )
            frame = pd.read_parquet(BytesIO(content))
    except AppError:
        raise
    except Exception:
        raise AppError(
            "invalid_file", "Could not read the selected file format.", 422
        ) from None
    if len(frame) > 100000:
        raise AppError("import_too_large", "Import at most 100000 rows.", 413)
    columns = [
        mapping.timestamp_column,
        mapping.open_column,
        mapping.high_column,
        mapping.low_column,
        mapping.close_column,
    ]
    if mapping.volume_column:
        columns.append(mapping.volume_column)
    if not frame.columns.is_unique or any(c not in frame.columns for c in columns):
        raise AppError(
            "invalid_mapping", "Mapped columns are missing or duplicated.", 422
        )
    candles: dict[datetime, Candle] = {}
    issues = []
    failed = 0
    duplicates = 0
    for number, (_, row) in enumerate(frame.iterrows(), start=1):
        try:
            raw = row[mapping.timestamp_column]
            # Require an ISO/date string or a native Parquet timestamp.
            # Numeric epochs need explicit conversion before importing.
            if not isinstance(raw, (str, datetime, pd.Timestamp)):
                raise ValueError("ambiguous timestamp")
            stamp = pd.Timestamp(raw)
            if pd.isna(stamp):
                raise ValueError("missing timestamp")
            if stamp.tzinfo is None:
                stamp = stamp.tz_localize(
                    mapping.source_timezone, ambiguous="raise", nonexistent="raise"
                )
            volume = row[mapping.volume_column] if mapping.volume_column else None
            open_time = stamp.to_pydatetime()
            if not isinstance(open_time, datetime):
                raise ValueError("Invalid timestamp")
            candle = Candle(
                instrument_id=f"{mapping.exchange}:{mapping.symbol}",
                provider_id=mapping.source,
                timeframe=mapping.timeframe,
                price_basis=mapping.price_basis,
                open_time=open_time,
                open=Decimal(str(row[mapping.open_column])),
                high=Decimal(str(row[mapping.high_column])),
                low=Decimal(str(row[mapping.low_column])),
                close=Decimal(str(row[mapping.close_column])),
                volume=None
                if volume is None or str(volume) in {"", "nan", "<NA>"}
                else Decimal(str(volume)),
                is_closed=mapping.is_closed,
            )
            if candle.open_time >= datetime.now(UTC):
                raise ValueError("future timestamp")
            if candle.open_time in candles:
                duplicates += 1
                # Reject conflicting duplicates, preserving the first valid row.
                if candle != candles[candle.open_time]:
                    failed += 1
                    issues.append(f"Row {number}: conflicting duplicate timestamp.")
                continue
            candles[candle.open_time] = candle
        except Exception:
            failed += 1
            issues.append(f"Row {number}: invalid timestamp or OHLCV.")
    return (
        sorted(candles.values(), key=lambda c: c.open_time),
        len(frame),
        failed,
        duplicates,
        issues,
    )


def import_candles(
    database: Database, content: bytes, file_format: str, mapping: ImportMapping
) -> ImportResult:
    candles, received, failed, duplicates, issues = parse_import(
        content, file_format, mapping
    )
    instrument = ProviderInstrument(
        instrument_id=f"{mapping.exchange}:{mapping.symbol}",
        provider_symbol=mapping.symbol,
        name=mapping.symbol,
        exchange=mapping.exchange,
        currency="MYR" if mapping.exchange == "XKLS" else "USD",
        timezone="Asia/Kuala_Lumpur"
        if mapping.exchange == "XKLS"
        else "America/New_York",
    )
    instrument_id = persist_candles(
        database, instrument, candles, mapping.source, tuple(issues)
    )
    return ImportResult(
        instrument_id=instrument_id,
        timeframe=mapping.timeframe,
        price_basis=mapping.price_basis,
        provider_id=mapping.source,
        received=received,
        written=len(candles),
        failed=failed,
        duplicates=duplicates,
        issues=issues[:100],
    )
