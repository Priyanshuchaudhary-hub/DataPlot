import os
import uuid
from datetime import datetime, timezone, timedelta
from typing import List
from fastapi import APIRouter, Depends, Response, status
from fastapi.responses import FileResponse, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.core.database import get_db
from app.core.deps import get_current_user, require_workspace_role
from app.core.errors import NotFoundError, ForbiddenError
from app.reports.generator import generate_pdf_report
from app.data_engine.storage import get_storage
from app.models.models import User, Dataset, DatasetVersion, Report, QueryHistory, Chart, WorkspaceMember, AuditLog
from app.schemas.common import ApiResponse
from app.schemas.reports import ReportGenerateRequest, ReportResponse

router = APIRouter(prefix="/reports", tags=["reports"])

@router.get("", response_model=ApiResponse[List[ReportResponse]])
async def list_reports(
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    stmt = select(Report).where(Report.workspace_id == membership.workspace_id).order_by(desc(Report.created_at))
    reports = (await db.execute(stmt)).scalars().all()
    
    result = []
    for r in reports:
        res_r = ReportResponse.model_validate(r)
        res_r.download_url = f"/api/v1/reports/{r.id}/download"
        result.append(res_r)
        
    return ApiResponse(data=result)

@router.post("/generate", response_model=ApiResponse[ReportResponse], status_code=status.HTTP_201_CREATED)
async def generate_report(
    req: ReportGenerateRequest,
    current_user: User = Depends(get_current_user),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst")),
    db: AsyncSession = Depends(get_db)
):
    d = (await db.execute(select(Dataset).where(Dataset.id == req.dataset_id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    v = (await db.execute(select(DatasetVersion).where(DatasetVersion.dataset_id == req.dataset_id).order_by(desc(DatasetVersion.version)).limit(1))).scalar_one_or_none()
    if not v:
        raise NotFoundError("Dataset version")

    # Fetch queries
    queries_data = []
    if req.query_history_ids:
        q_stmt = select(QueryHistory).where(QueryHistory.id.in_(req.query_history_ids))
        q_rows = (await db.execute(q_stmt)).scalars().all()
        queries_data = [{"question": q.question, "sql": q.generated_sql, "explanation": f"Executed in {q.execution_ms}ms"} for q in q_rows]

    report_id = str(uuid.uuid4())
    storage = get_storage()
    storage_key = f"workspaces/{membership.workspace_id}/reports/{report_id}.pdf"
    local_pdf_path = storage.get_local_path(storage_key)
    os.makedirs(os.path.dirname(local_pdf_path), exist_ok=True)

    # Generate PDF
    provenance = {
        "original_filename": d.original_filename,
        "row_count": v.row_count,
        "transform_summary": v.transform_json.get("summary") if v.transform_json else "Original version (untouched)"
    }

    pdf_bytes = generate_pdf_report(
        title=req.title.strip(),
        dataset_name=d.name,
        version=v.version,
        provenance=provenance,
        profile_summary=v.profile_json or {},
        query_results=queries_data,
        output_path=local_pdf_path
    )
    storage.save(storage_key, pdf_bytes)

    new_report = Report(
        id=report_id,
        workspace_id=membership.workspace_id,
        dataset_id=req.dataset_id,
        user_id=current_user.id,
        title=req.title.strip(),
        options_json=req.model_dump(),
        file_path=storage_key,
        status="ready",
        expires_at=datetime.now(timezone.utc) + timedelta(days=7)
    )
    db.add(new_report)

    audit = AuditLog(
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        action="generate_report",
        resource_type="report",
        resource_id=report_id,
        metadata_json={"title": req.title}
    )
    db.add(audit)
    await db.commit()
    await db.refresh(new_report)

    res = ReportResponse.model_validate(new_report)
    res.download_url = f"/api/v1/reports/{new_report.id}/download"
    return ApiResponse(data=res)

@router.get("/{id}/download")
async def download_report(
    id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    r = (await db.execute(select(Report).where(Report.id == id, Report.workspace_id == membership.workspace_id))).scalar_one_or_none()
    if not r or not r.file_path:
        # Return 404 (not 403) to prevent resource enumeration
        raise NotFoundError("Report")

    storage = get_storage()
    try:
        data = storage.get(r.file_path)
    except Exception:
        raise NotFoundError("Report file artifact")

    audit = AuditLog(
        workspace_id=membership.workspace_id,
        user_id=membership.user_id,
        action="download_report",
        resource_type="report",
        resource_id=id
    )
    db.add(audit)
    await db.commit()

    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{r.title.replace(" ", "_")}.pdf"'}
    )
