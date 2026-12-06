import json
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Request
from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.common.errors import AppError
from app.providers.base import PriceBasis, Timeframe

router = APIRouter(prefix="/api/v1/monitor", tags=["monitor"])


class SeriesSelection(BaseModel):
    instrument_id: str = Field(pattern=r"^[1-9][0-9]*$")
    provider_id: str = Field(min_length=1, max_length=64)
    timeframe: Timeframe
    price_basis: PriceBasis


class LayoutConfig(BaseModel):
    logarithmic: bool = False
    auto_scale: bool = True
    macd_fast: int = Field(default=12, ge=2, le=500)
    macd_slow: int = Field(default=26, ge=2, le=500)
    macd_signal: int = Field(default=9, ge=2, le=500)
    series: SeriesSelection | None = None
    indicators: list[
        Literal[
            "ema",
            "sma",
            "rsi",
            "atr",
            "macd",
            "ema_5",
            "ema_10",
            "ema_20",
            "ema_50",
            "ema_100",
            "ema_200",
        ]
    ] = Field(default_factory=list, max_length=11)
    period: int = Field(default=20, ge=2, le=500)

    @model_validator(mode="after")
    def validate_macd(self) -> "LayoutConfig":
        if self.macd_fast >= self.macd_slow:
            raise ValueError("MACD fast period must be smaller than slow")
        return self


class LayoutUpdate(BaseModel):
    version: int = Field(ge=0, le=2147483646)
    config: LayoutConfig


def unavailable() -> AppError:
    return AppError(
        "database_unavailable", "Monitor persistence requires PostgreSQL migrations."
    )


@router.get("/layout")
def layout(request: Request) -> dict[str, object]:
    try:
        with request.app.state.database.engine.connect() as connection:
            row = (
                connection.execute(
                    text(
                        "SELECT version,config FROM zyinv_chart_layouts "
                        "WHERE name='default'"
                    )
                )
                .mappings()
                .first()
            )
            return (
                dict(row)
                if row
                else {"version": 0, "config": LayoutConfig().model_dump()}
            )
    except SQLAlchemyError:
        raise unavailable() from None


@router.put("/layout")
def save_layout(request: Request, body: LayoutUpdate) -> dict[str, object]:
    try:
        with request.app.state.database.engine.begin() as connection:
            row = (
                connection.execute(
                    text(
                        "INSERT INTO zyinv_chart_layouts (name,version,config) "
                        "SELECT 'default',1,CAST(:config AS jsonb) WHERE :version=0 "
                        "ON CONFLICT (name) DO NOTHING RETURNING version,config"
                    ),
                    {"config": body.config.model_dump_json(), "version": body.version},
                )
                .mappings()
                .first()
            )
            if row is None:
                row = (
                    connection.execute(
                        text(
                            "UPDATE zyinv_chart_layouts SET version=version+1, "
                            "config=CAST(:config AS jsonb),updated_at=now() "
                            "WHERE name='default' AND version=:version "
                            "RETURNING version,config"
                        ),
                        {
                            "config": body.config.model_dump_json(),
                            "version": body.version,
                        },
                    )
                    .mappings()
                    .first()
                )
            if row is None:
                raise AppError(
                    "layout_conflict",
                    "Layout changed on another device. Reload layout before saving.",
                    409,
                )
            return dict(row)
    except SQLAlchemyError:
        raise unavailable() from None


@router.get("/watchlist/symbols")
def watchlist_symbols(request: Request) -> list[str]:
    try:
        with request.app.state.database.engine.connect() as connection:
            return list(
                connection.scalars(
                    text(
                        "SELECT s.chart_symbol FROM zyinv_watchlist_symbols s "
                        "JOIN zyinv_watchlists l ON l.id=s.watchlist_id "
                        "WHERE l.name='Main' ORDER BY s.position"
                    )
                )
            )
    except SQLAlchemyError:
        raise unavailable() from None


@router.get("/watchlist")
def watchlist(request: Request) -> list[dict[str, object]]:
    try:
        with request.app.state.database.engine.connect() as connection:
            rows = connection.execute(
                text(
                    "SELECT w.id,i.id::text AS instrument_id,i.symbol,i.name,"
                    "w.provider AS provider_id,w.timeframe,w.price_basis, "
                    "quote.close_price AS last_close,quote.open_time AS last_time, "
                    "quote.close_price-prior.close_price AS change, "
                    "CASE WHEN prior.close_price<>0 THEN "
                    "100*(quote.close_price-prior.close_price)/prior.close_price "
                    "END AS change_percent "
                    "FROM zyinv_watchlist_items w "
                    "JOIN zyinv_instruments i ON i.id=w.instrument_id "
                    "JOIN zyinv_watchlists l ON l.id=w.watchlist_id "
                    "LEFT JOIN LATERAL (SELECT c.close_price,c.open_time "
                    "FROM zyinv_market_candles c "
                    "JOIN zyinv_data_providers p ON p.id=c.provider_id "
                    "WHERE c.instrument_id=w.instrument_id AND p.code=w.provider "
                    "AND c.timeframe=w.timeframe AND c.price_basis=w.price_basis "
                    "AND c.is_closed ORDER BY c.open_time DESC LIMIT 1) quote ON true "
                    "LEFT JOIN LATERAL (SELECT c.close_price "
                    "FROM zyinv_market_candles c "
                    "JOIN zyinv_data_providers p ON p.id=c.provider_id "
                    "WHERE c.instrument_id=w.instrument_id AND p.code=w.provider "
                    "AND c.timeframe=w.timeframe AND c.price_basis=w.price_basis "
                    "AND c.is_closed AND c.open_time<quote.open_time "
                    "ORDER BY c.open_time DESC LIMIT 1) prior ON true "
                    "WHERE l.name='Main' ORDER BY w.id"
                )
            ).mappings()
            return [dict(row) for row in rows]
    except SQLAlchemyError:
        raise unavailable() from None


@router.post("/watchlist")
def add_watchlist(request: Request, body: SeriesSelection) -> dict[str, str]:
    try:
        with request.app.state.database.engine.begin() as connection:
            exists = connection.scalar(
                text(
                    "SELECT EXISTS (SELECT 1 FROM zyinv_market_candles c "
                    "JOIN zyinv_data_providers p ON p.id=c.provider_id "
                    "WHERE c.instrument_id=:id AND p.code=:provider "
                    "AND c.timeframe=:timeframe AND c.price_basis=:basis)"
                ),
                {
                    "id": int(body.instrument_id),
                    "provider": body.provider_id,
                    "timeframe": body.timeframe.value,
                    "basis": body.price_basis.value,
                },
            )
            if not exists:
                raise AppError("series_required", "Select a stored candle series.", 422)
            ident = connection.scalar(
                text(
                    "INSERT INTO zyinv_watchlists (name) VALUES ('Main') "
                    "ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO zyinv_watchlist_items "
                    "(watchlist_id,instrument_id,provider,timeframe,price_basis) "
                    "VALUES (:list,:id,:provider,:timeframe,:basis) "
                    "ON CONFLICT DO NOTHING"
                ),
                {
                    "list": ident,
                    "id": int(body.instrument_id),
                    "provider": body.provider_id,
                    "timeframe": body.timeframe.value,
                    "basis": body.price_basis.value,
                },
            )
        return {"status": "saved"}
    except SQLAlchemyError:
        raise unavailable() from None


@router.delete("/watchlist/{item_id}")
def remove_watchlist(request: Request, item_id: int) -> dict[str, str]:
    try:
        with request.app.state.database.engine.begin() as connection:
            connection.execute(
                text("DELETE FROM zyinv_watchlist_items WHERE id=:id"), {"id": item_id}
            )
        return {"status": "removed"}
    except SQLAlchemyError:
        raise unavailable() from None


class DrawingPoint(BaseModel):
    time: AwareDatetime
    price: float = Field(allow_inf_nan=False)

    @field_validator("time")
    @classmethod
    def utc_time(cls, value: datetime) -> datetime:
        return value.astimezone(UTC)


class DrawingUpdate(BaseModel):
    instrument_id: str = Field(pattern=r"^[1-9][0-9]*$")
    provider_id: str = Field(min_length=1, max_length=64)
    price_basis: PriceBasis
    kind: Literal["horizontal", "trend"]
    points: list[DrawingPoint] = Field(min_length=1, max_length=2)
    version: int = Field(ge=0, le=2147483646)
    deleted: bool = False

    @model_validator(mode="after")
    def validate_points(self) -> "DrawingUpdate":
        if len(self.points) != (1 if self.kind == "horizontal" else 2):
            raise ValueError("Wrong point count")
        if self.kind == "trend" and self.points[0].time == self.points[1].time:
            raise ValueError("Trend points need distinct timestamps")
        return self


@router.get("/drawings")
def drawings(
    request: Request, instrument_id: int, provider: str, price_basis: PriceBasis
) -> list[dict[str, object]]:
    try:
        with request.app.state.database.engine.connect() as connection:
            rows = connection.execute(
                text(
                    "SELECT d.id::text,d.instrument_id::text,p.code AS provider_id,"
                    "d.price_basis,d.kind,d.points,d.version,d.deleted "
                    "FROM zyinv_chart_drawings d "
                    "JOIN zyinv_data_providers p ON p.id=d.provider_id "
                    "WHERE d.instrument_id=:id AND p.code=:provider "
                    "AND d.price_basis=:basis "
                    "AND NOT d.deleted ORDER BY d.id"
                ),
                {"id": instrument_id, "provider": provider, "basis": price_basis.value},
            ).mappings()
            return [dict(row) for row in rows]
    except SQLAlchemyError:
        raise unavailable() from None


@router.put("/drawings/{drawing_id}")
def save_drawing(
    request: Request, drawing_id: UUID, body: DrawingUpdate
) -> dict[str, object]:
    try:
        with request.app.state.database.engine.begin() as connection:
            provider_id = connection.scalar(
                text(
                    "SELECT p.id FROM zyinv_data_providers p WHERE p.code=:provider "
                    "AND EXISTS (SELECT 1 FROM zyinv_instrument_mappings m "
                    "WHERE m.instrument_id=:instrument AND m.provider_id=p.id)"
                ),
                {"provider": body.provider_id, "instrument": int(body.instrument_id)},
            )
            if provider_id is None:
                raise AppError(
                    "mapping_required",
                    "Drawing needs a stored instrument/provider mapping.",
                    422,
                )
            params = {
                "id": str(drawing_id),
                "instrument": int(body.instrument_id),
                "provider": provider_id,
                "basis": body.price_basis.value,
                "kind": body.kind,
                "points": json.dumps(
                    [point.model_dump(mode="json") for point in body.points]
                ),
                "version": body.version,
                "deleted": body.deleted,
            }
            row = connection.execute(
                text(
                    "INSERT INTO zyinv_chart_drawings "
                    "(id,instrument_id,provider_id,price_basis,kind, "
                    "points,version,deleted) "
                    "SELECT CAST(:id AS uuid),:instrument,:provider,:basis,:kind, "
                    "CAST(:points AS jsonb),1,:deleted "
                    "WHERE :version=0 ON CONFLICT (id) DO NOTHING RETURNING version"
                ),
                params,
            ).first()
            if row is None:
                row = connection.execute(
                    text(
                        "UPDATE zyinv_chart_drawings SET kind=:kind, "
                        "points=CAST(:points AS jsonb),"
                        "version=version+1,deleted=:deleted WHERE id=CAST(:id AS uuid) "
                        "AND instrument_id=:instrument AND provider_id=:provider "
                        "AND price_basis=:basis AND version=:version RETURNING version"
                    ),
                    params,
                ).first()
            if row is None:
                raise AppError(
                    "drawing_conflict",
                    "Drawing changed on another device. "
                    "Refresh drawings before editing.",
                    409,
                )
            return {
                "id": str(drawing_id),
                **body.model_dump(mode="json"),
                "version": row[0],
            }
    except SQLAlchemyError:
        raise unavailable() from None


@router.get("/drawings/{drawing_id}")
def drawing_by_id(request: Request, drawing_id: UUID) -> dict[str, object]:
    try:
        with request.app.state.database.engine.connect() as connection:
            row = (
                connection.execute(
                    text(
                        "SELECT d.id::text,d.instrument_id::text,p.code AS provider_id,"
                        "d.price_basis,d.kind,d.points,d.version,d.deleted "
                        "FROM zyinv_chart_drawings d "
                        "JOIN zyinv_data_providers p ON p.id=d.provider_id "
                        "WHERE d.id=CAST(:id AS uuid)"
                    ),
                    {"id": str(drawing_id)},
                )
                .mappings()
                .first()
            )
            if row is None:
                raise AppError("drawing_not_found", "Drawing not found.", 404)
            return dict(row)
    except SQLAlchemyError:
        raise unavailable() from None
