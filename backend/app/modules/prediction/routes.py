from fastapi import APIRouter, Request

from app.modules.prediction.schemas import (
    PredictionRequest,
    PredictionRun,
    RunSummary,
)
from app.modules.prediction.service import (
    create_run,
    evaluate_run,
    get_run,
    list_runs,
)

router = APIRouter(prefix="/api/v1/predictions", tags=["predictions"])


@router.post("/runs", response_model=PredictionRun)
def create(request: Request, body: PredictionRequest) -> PredictionRun:
    return create_run(request.app.state.database, body)


@router.get("/runs", response_model=list[RunSummary])
def runs(request: Request) -> list[RunSummary]:
    return list_runs(request.app.state.database)


@router.get("/runs/{run_id}", response_model=PredictionRun)
def run(request: Request, run_id: int) -> PredictionRun:
    return get_run(request.app.state.database, run_id)


@router.post("/runs/{run_id}/evaluate", response_model=PredictionRun)
def evaluate(request: Request, run_id: int) -> PredictionRun:
    return evaluate_run(request.app.state.database, run_id)
