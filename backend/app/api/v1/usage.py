from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.core.database import get_db
from app.core.deps import require_workspace_role
from app.models.models import UsageEvent, WorkspaceMember
from app.schemas.common import ApiResponse

router = APIRouter(prefix="/usage", tags=["usage"])

@router.get("")
async def get_workspace_usage(
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    stmt = (
        select(UsageEvent.event_type, func.sum(UsageEvent.quantity))
        .where(UsageEvent.workspace_id == membership.workspace_id)
        .group_by(UsageEvent.event_type)
    )
    rows = (await db.execute(stmt)).all()
    usage_dict = {row[0]: int(row[1]) for row in rows}

    return ApiResponse(
        data={
            "queries": usage_dict.get("query", 0),
            "uploads": usage_dict.get("upload", 0),
            "ml_jobs": usage_dict.get("ml_job", 0),
            "llm_tokens": usage_dict.get("llm_tokens", 0)
        }
    )
