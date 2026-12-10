from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.common.errors import AppError, handle_app_error
from app.core.config import Settings, get_settings
from app.core.database import Database
from app.modules.backtesting.routes import router as backtesting_router
from app.modules.market.routes import router as market_router
from app.modules.monitor.routes import router as monitor_router
from app.modules.prediction.routes import router as prediction_router
from app.modules.research.routes import router as research_router
from app.modules.screener.routes import router as screener_router
from app.modules.system.connections import ConnectionChecks
from app.modules.system.schemas import ProviderStatuses, SystemStatus
from app.modules.system.service import VERSION, provider_statuses
from app.storage.service import StorageService


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    database = Database(settings)
    connections = ConnectionChecks(settings, database)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        try:
            if settings.app_env != "test":
                await connections.check()
            yield
        finally:
            database.dispose()

    app = FastAPI(title=settings.app_name, version=VERSION, lifespan=lifespan)
    app.include_router(market_router)
    app.include_router(research_router)
    app.include_router(screener_router)
    app.include_router(prediction_router)
    app.include_router(backtesting_router)
    app.include_router(monitor_router)
    app.state.settings = settings
    app.state.database = database
    app.state.storage = StorageService(settings)
    app.state.connections = connections
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type"],
    )
    app.add_exception_handler(AppError, handle_app_error)
    app.add_exception_handler(Exception, handle_app_error)

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: object, error: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "validation_error",
                    "message": "Request does not match the expected schema.",
                }
            },
        )

    @app.exception_handler(HTTPException)
    async def http_error_handler(request: object, error: HTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=error.status_code,
            headers=error.headers,
            content={"error": {"code": "http_error", "message": str(error.detail)}},
        )

    @app.get("/api/v1/health", tags=["system"])
    def health() -> dict[str, str]:
        return {"status": "ok", "version": VERSION}

    @app.get("/api/v1/system/status", response_model=SystemStatus, tags=["system"])
    def status() -> SystemStatus:
        return connections.status()

    @app.post(
        "/api/v1/system/check-connections", response_model=SystemStatus, tags=["system"]
    )
    async def check_connections() -> SystemStatus:
        return await connections.check()

    @app.get(
        "/api/v1/providers/status", response_model=ProviderStatuses, tags=["system"]
    )
    def providers() -> ProviderStatuses:
        provider_ids = {provider.id for provider in provider_statuses(settings)}
        return ProviderStatuses(
            checked_at=datetime.now(UTC),
            providers=[
                component
                for component in connections.status().components
                if component.id in provider_ids
            ],
        )

    return app


app = create_app()
