from fastapi import APIRouter, Request

from app.modules.screener.schemas import (
    SavedScreen,
    SavedScreenWrite,
    ScreenFilters,
    ScreenResult,
)
from app.modules.screener.service import (
    delete_screen,
    list_screens,
    run_screen,
    save_screen,
)

router = APIRouter(prefix="/api/v1/screener", tags=["screener"])


@router.post("/run", response_model=ScreenResult)
def run(request: Request, body: ScreenFilters) -> ScreenResult:
    return run_screen(request.app.state.database, body)


@router.get("/screens", response_model=list[SavedScreen])
def screens(request: Request) -> list[SavedScreen]:
    return list_screens(request.app.state.database)


@router.put("/screens", response_model=SavedScreen)
def save(request: Request, body: SavedScreenWrite) -> SavedScreen:
    return save_screen(request.app.state.database, body)


@router.delete("/screens/{name}", response_model=SavedScreen)
def remove(request: Request, name: str) -> SavedScreen:
    return delete_screen(request.app.state.database, name)
