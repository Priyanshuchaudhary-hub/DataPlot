import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.core.database import get_db
from app.core.deps import get_current_user, require_workspace_role
from app.core.errors import NotFoundError
from app.models.models import User, Dashboard, Chart, WorkspaceMember, AuditLog
from app.schemas.common import ApiResponse
from app.schemas.dashboards import (
    DashboardCreateRequest, DashboardUpdateRequest, DashboardResponse,
    ChartCreateRequest, ChartResponse
)

router = APIRouter(tags=["dashboards"])

# --- DASHBOARDS ---

@router.get("/dashboards", response_model=ApiResponse[List[DashboardResponse]])
async def list_dashboards(
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    stmt = select(Dashboard).where(Dashboard.workspace_id == membership.workspace_id).order_by(desc(Dashboard.created_at))
    dashboards = (await db.execute(stmt)).scalars().all()

    result = []
    for d in dashboards:
        c_stmt = select(Chart).where(Chart.dashboard_id == d.id).order_by(desc(Chart.created_at))
        charts = (await db.execute(c_stmt)).scalars().all()
        res_d = DashboardResponse.model_validate(d)
        res_d.charts = [ChartResponse.model_validate(c) for c in charts]
        result.append(res_d)

    return ApiResponse(data=result)

@router.post("/dashboards", response_model=ApiResponse[DashboardResponse], status_code=status.HTTP_201_CREATED)
async def create_dashboard(
    req: DashboardCreateRequest,
    current_user: User = Depends(get_current_user),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst")),
    db: AsyncSession = Depends(get_db)
):
    new_dash = Dashboard(
        id=str(uuid.uuid4()),
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        title=req.title.strip(),
        layout_json=req.layout_json or []
    )
    db.add(new_dash)

    audit = AuditLog(
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        action="create_dashboard",
        resource_type="dashboard",
        resource_id=new_dash.id,
        metadata_json={"title": new_dash.title}
    )
    db.add(audit)
    await db.commit()
    await db.refresh(new_dash)

    return ApiResponse(data=DashboardResponse.model_validate(new_dash))

@router.get("/dashboards/{id}", response_model=ApiResponse[DashboardResponse])
async def get_dashboard(
    id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    d = (await db.execute(select(Dashboard).where(Dashboard.id == id, Dashboard.workspace_id == membership.workspace_id))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dashboard")

    c_stmt = select(Chart).where(Chart.dashboard_id == d.id).order_by(desc(Chart.created_at))
    charts = (await db.execute(c_stmt)).scalars().all()
    res_d = DashboardResponse.model_validate(d)
    res_d.charts = [ChartResponse.model_validate(c) for c in charts]

    return ApiResponse(data=res_d)

@router.delete("/dashboards/{id}", response_model=ApiResponse[dict])
async def delete_dashboard(
    id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst"))
):
    d = (await db.execute(select(Dashboard).where(Dashboard.id == id, Dashboard.workspace_id == membership.workspace_id))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dashboard")

    await db.delete(d)
    await db.commit()
    return ApiResponse(data={"message": "Dashboard deleted successfully"})

# --- CHARTS ---

@router.get("/charts", response_model=ApiResponse[List[ChartResponse]])
async def list_charts(
    dataset_id: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    stmt = select(Chart).where(Chart.workspace_id == membership.workspace_id)
    if dataset_id:
        stmt = stmt.where(Chart.dataset_id == dataset_id)
    stmt = stmt.order_by(desc(Chart.created_at))

    charts = (await db.execute(stmt)).scalars().all()
    return ApiResponse(data=[ChartResponse.model_validate(c) for c in charts])

@router.post("/charts", response_model=ApiResponse[ChartResponse], status_code=status.HTTP_201_CREATED)
async def create_chart(
    req: ChartCreateRequest,
    current_user: User = Depends(get_current_user),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst")),
    db: AsyncSession = Depends(get_db)
):
    new_chart = Chart(
        id=str(uuid.uuid4()),
        dashboard_id=req.dashboard_id,
        workspace_id=membership.workspace_id,
        dataset_id=req.dataset_id,
        title=req.title.strip(),
        chart_type=req.chart_type,
        config_json=req.config_json,
        source_sql=req.source_sql
    )
    db.add(new_chart)
    await db.commit()
    await db.refresh(new_chart)

    return ApiResponse(data=ChartResponse.model_validate(new_chart))

@router.delete("/charts/{id}", response_model=ApiResponse[dict])
async def delete_chart(
    id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst"))
):
    c = (await db.execute(select(Chart).where(Chart.id == id, Chart.workspace_id == membership.workspace_id))).scalar_one_or_none()
    if not c:
        raise NotFoundError("Chart")

    await db.delete(c)
    await db.commit()
    return ApiResponse(data={"message": "Chart deleted successfully"})
