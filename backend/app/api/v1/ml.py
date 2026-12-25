import uuid
from typing import Optional
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
import pandas as pd
from app.core.database import get_db
from app.core.deps import get_current_user, require_workspace_role
from app.core.errors import NotFoundError
from app.data_engine.parquet_io import read_dataframe_from_parquet
from app.ml.forecasting import run_forecast_pipeline
from app.ml.anomaly import detect_anomalies
from app.models.models import User, Dataset, DatasetVersion, WorkspaceMember, AuditLog, UsageEvent
from app.schemas.common import ApiResponse
from app.schemas.ml import ForecastRequest, ForecastResult, AnomalyRequest, AnomalyResult

router = APIRouter(prefix="/ml", tags=["ml"])

@router.post("/forecast", response_model=ApiResponse[ForecastResult])
async def forecast_timeseries(
    req: ForecastRequest,
    current_user: User = Depends(get_current_user),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst")),
    db: AsyncSession = Depends(get_db)
):
    d = (await db.execute(select(Dataset).where(Dataset.id == req.dataset_id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    v_stmt = select(DatasetVersion).where(DatasetVersion.dataset_id == req.dataset_id)
    if req.version:
        v_stmt = v_stmt.where(DatasetVersion.version == req.version)
    else:
        v_stmt = v_stmt.order_by(desc(DatasetVersion.version))

    v = (await db.execute(v_stmt.limit(1))).scalar_one_or_none()
    if not v:
        raise NotFoundError("Dataset version")

    df = read_dataframe_from_parquet(v.parquet_path)

    result = run_forecast_pipeline(
        df=df,
        date_column=req.date_column,
        target_column=req.target_column,
        horizon=req.horizon,
        frequency=req.frequency,
        aggregation=req.aggregation
    )

    audit = AuditLog(
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        action="forecast",
        resource_type="dataset",
        resource_id=req.dataset_id,
        metadata_json={"target": req.target_column, "horizon": req.horizon, "best_model": result.best_model}
    )
    usage = UsageEvent(
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        event_type="ml_job",
        quantity=1
    )
    db.add(audit)
    db.add(usage)
    await db.commit()

    return ApiResponse(data=result)

@router.post("/anomaly", response_model=ApiResponse[AnomalyResult])
async def analyze_anomalies(
    req: AnomalyRequest,
    current_user: User = Depends(get_current_user),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst")),
    db: AsyncSession = Depends(get_db)
):
    d = (await db.execute(select(Dataset).where(Dataset.id == req.dataset_id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    v_stmt = select(DatasetVersion).where(DatasetVersion.dataset_id == req.dataset_id)
    if req.version:
        v_stmt = v_stmt.where(DatasetVersion.version == req.version)
    else:
        v_stmt = v_stmt.order_by(desc(DatasetVersion.version))

    v = (await db.execute(v_stmt.limit(1))).scalar_one_or_none()
    if not v:
        raise NotFoundError("Dataset version")

    df = read_dataframe_from_parquet(v.parquet_path)

    result = detect_anomalies(
        df=df,
        method=req.method,
        columns=req.columns,
        contamination=req.contamination
    )

    audit = AuditLog(
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        action="anomaly_detection",
        resource_type="dataset",
        resource_id=req.dataset_id,
        metadata_json={"method": req.method, "anomalies_found": result.anomaly_count}
    )
    usage = UsageEvent(
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        event_type="ml_job",
        quantity=1
    )
    db.add(audit)
    db.add(usage)
    await db.commit()

    return ApiResponse(data=result)
