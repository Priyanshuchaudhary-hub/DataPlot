from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.core.database import get_db
from app.core.deps import require_workspace_role
from app.models.models import AuditLog, WorkspaceMember
from app.schemas.common import ApiResponse

router = APIRouter(prefix="/audit", tags=["audit"])

@router.get("")
async def list_audit_logs(
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    stmt = (
        select(AuditLog)
        .where(AuditLog.workspace_id == membership.workspace_id)
        .order_by(desc(AuditLog.created_at))
        .limit(limit)
    )
    logs = (await db.execute(stmt)).scalars().all()
    
    return ApiResponse(
        data=[
            {
                "id": l.id,
                "action": l.action,
                "resource_type": l.resource_type,
                "resource_id": l.resource_id,
                "metadata": l.metadata_json,
                "ip_hash": l.ip_hash,
                "created_at": l.created_at.isoformat()
            }
            for l in logs
        ]
    )
