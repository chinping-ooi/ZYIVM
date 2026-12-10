from datetime import UTC, date, datetime

from fastapi import APIRouter, Request
from starlette.concurrency import run_in_threadpool

from app.common.errors import AppError
from app.modules.research.calculations import financial_analysis, macro_analysis
from app.modules.research.providers import fred_observations, sec_reports
from app.modules.research.repository import save_snapshot, snapshots
from app.modules.research.schemas import (
    FinancialReport,
    FredRequest,
    MacroSeries,
    ResearchImport,
    SecRequest,
)

router = APIRouter(prefix="/api/v1/research", tags=["fundamental-macro"])

MACRO_CATALOG = [
    {"id": "CPIAUCSL", "name": "US CPI · 美国消费者价格指数"},
    {"id": "PPIACO", "name": "US PPI · 美国生产者价格指数"},
    {"id": "FEDFUNDS", "name": "Federal funds rate · 联邦基金利率"},
    {"id": "GDP", "name": "US GDP · 美国国内生产总值"},
    {"id": "UNRATE", "name": "Unemployment rate · 失业率"},
    {"id": "PAYEMS", "name": "Nonfarm payrolls · 非农就业人数"},
    {"id": "DGS10", "name": "10-year Treasury yield · 十年国债收益率"},
    {"id": "DTWEXBGS", "name": "Broad dollar index · 广义美元指数"},
]


@router.get("/catalog")
def catalog() -> dict:
    return {
        "macro": MACRO_CATALOG,
        "availability": {
            "sec": (
                "USD US-GAAP statements by CIK. Requires enabled SEC provider and "
                "identifying User-Agent."
            ),
            "malaysia": (
                "Import published financial statements with source URL, currency "
                "and revision."
            ),
            "bnm": "Import official published observations and central bank events.",
            "pmi": (
                "Import a licensed or official published series. No assumed free "
                "FRED mapping."
            ),
            "calendar": (
                "Official TradingView calendar remains available in the sidebar. "
                "Research actual/expected/previous values require an explicit "
                "source import."
            ),
        },
    }


@router.get("/snapshots")
def list_snapshots(request: Request) -> list[dict]:
    return snapshots(request.app.state.database)


@router.post("/sec")
async def sync_sec(request: Request, body: SecRequest) -> dict:
    payload = await sec_reports(request.app.state.settings, body.cik, body.as_of)
    return await run_in_threadpool(
        save_snapshot,
        request.app.state.database,
        "financial",
        f"CIK{body.cik.zfill(10)}",
        "sec_edgar",
        payload,
    )


@router.post("/fred")
async def sync_fred(request: Request, body: FredRequest) -> dict:
    payload = await fred_observations(request.app.state.settings, body)
    return await run_in_threadpool(
        save_snapshot,
        request.app.state.database,
        "macro",
        body.series_id,
        "fred",
        payload,
    )


@router.post("/imports")
def import_research(request: Request, body: ResearchImport) -> dict:
    if body.kind == "financial":
        payload = {"reports": [r.model_dump(mode="json") for r in body.reports]}
        subject = body.reports[0].subject
    else:
        assert body.macro is not None
        payload = body.macro.model_dump(mode="json")
        subject = body.macro.subject
    return save_snapshot(
        request.app.state.database, body.kind, subject, "official_import", payload
    )


@router.get("/snapshots/{snapshot_id}")
def read_snapshot(request: Request, snapshot_id: int, as_of: date) -> dict:
    if as_of > datetime.now(UTC).date():
        raise AppError("invalid_as_of", "As-of date must not be in the future.", 422)
    rows = snapshots(request.app.state.database, snapshot_id)
    if not rows:
        raise AppError("snapshot_not_found", "Research snapshot not found.", 404)
    row = rows[0]
    payload = row["payload"]
    if row["kind"] == "financial":
        analysis = financial_analysis(
            [FinancialReport.model_validate(r) for r in payload["reports"]], as_of
        )
    elif row["provider"] == "fred":
        if date.fromisoformat(payload["vintage"]) > as_of:
            raise AppError(
                "vintage_after_as_of",
                (
                    "This snapshot was requested for a later vintage. Sync the "
                    "requested historical vintage."
                ),
                422,
            )
        analysis = payload
    else:
        analysis = macro_analysis(MacroSeries.model_validate(payload), as_of)
    return {**row, "analysis": analysis}
