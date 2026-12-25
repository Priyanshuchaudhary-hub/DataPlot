from typing import Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.models import Workspace, WorkspaceMember


async def get_primary_membership(db: AsyncSession, user_id: str) -> Optional[WorkspaceMember]:
    """Return a deterministic single membership for a user who may belong to several workspaces."""
    res = await db.execute(
        select(WorkspaceMember)
        .join(Workspace, Workspace.id == WorkspaceMember.workspace_id)
        .where(WorkspaceMember.user_id == user_id)
        .order_by(Workspace.created_at.asc(), WorkspaceMember.id.asc())
        .limit(1)
    )
    return res.scalars().first()


async def get_workspace_membership(
    db: AsyncSession, user_id: str, workspace_id: str
) -> Optional[WorkspaceMember]:
    res = await db.execute(
        select(WorkspaceMember)
        .join(Workspace, Workspace.id == WorkspaceMember.workspace_id)
        .where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    return res.scalars().first()


async def resolve_active_membership(
    db: AsyncSession, user_id: str, preferred_workspace_id: Optional[str] = None
) -> Optional[WorkspaceMember]:
    """Resolve the requested workspace membership, falling back to the user's primary workspace."""
    if preferred_workspace_id:
        member = await get_workspace_membership(db, user_id, preferred_workspace_id)
        if member:
            return member
    return await get_primary_membership(db, user_id)
