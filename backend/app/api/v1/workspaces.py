from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, delete
from app.core.database import get_db
from app.core.deps import get_current_user, require_workspace_role
from app.core.errors import NotFoundError, ForbiddenError, ValidationError
from app.models.models import (
    User, Workspace, WorkspaceMember, AuditLog, Dataset, DatasetVersion,
    QueryHistory, Job, Dashboard, Chart, Report, UsageEvent
)
from app.schemas.common import ApiResponse
from app.schemas.workspaces import (
    WorkspaceCreateRequest, WorkspaceUpdateRequest, WorkspaceResponse,
    WorkspaceMemberResponse, AddMemberRequest, UpdateMemberRoleRequest
)

router = APIRouter(prefix="/workspaces", tags=["workspaces"])

@router.get("", response_model=ApiResponse[List[WorkspaceResponse]])
async def list_workspaces(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    stmt = (
        select(Workspace, WorkspaceMember.role)
        .join(WorkspaceMember, Workspace.id == WorkspaceMember.workspace_id)
        .where(WorkspaceMember.user_id == current_user.id)
        .order_by(Workspace.created_at.desc())
    )
    result = await db.execute(stmt)
    rows = result.all()

    workspaces = []
    for ws, role in rows:
        count_stmt = select(func.count(WorkspaceMember.id)).where(WorkspaceMember.workspace_id == ws.id)
        member_count = (await db.execute(count_stmt)).scalar() or 1
        workspaces.append(
            WorkspaceResponse(
                id=ws.id,
                name=ws.name,
                owner_id=ws.owner_id,
                role=role,
                retention_days=ws.retention_days,
                created_at=ws.created_at,
                member_count=member_count
            )
        )
    return ApiResponse(data=workspaces)

@router.post("", response_model=ApiResponse[WorkspaceResponse], status_code=status.HTTP_201_CREATED)
async def create_workspace(
    req: WorkspaceCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    ws = Workspace(
        name=req.name.strip(),
        owner_id=current_user.id
    )
    db.add(ws)
    await db.flush()

    member = WorkspaceMember(
        workspace_id=ws.id,
        user_id=current_user.id,
        role="owner"
    )
    db.add(member)

    audit = AuditLog(
        workspace_id=ws.id,
        user_id=current_user.id,
        action="create_workspace",
        resource_type="workspace",
        resource_id=ws.id,
        metadata_json={"name": ws.name}
    )
    db.add(audit)
    await db.commit()
    await db.refresh(ws)

    return ApiResponse(
        data=WorkspaceResponse(
            id=ws.id,
            name=ws.name,
            owner_id=ws.owner_id,
            role="owner",
            retention_days=ws.retention_days,
            created_at=ws.created_at,
            member_count=1
        )
    )

@router.get("/{id}", response_model=ApiResponse[WorkspaceResponse])
async def get_workspace(
    id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    ws = (await db.execute(select(Workspace).where(Workspace.id == id))).scalar_one_or_none()
    if not ws:
        raise NotFoundError("Workspace")

    count_stmt = select(func.count(WorkspaceMember.id)).where(WorkspaceMember.workspace_id == ws.id)
    member_count = (await db.execute(count_stmt)).scalar() or 1

    return ApiResponse(
        data=WorkspaceResponse(
            id=ws.id,
            name=ws.name,
            owner_id=ws.owner_id,
            role=membership.role,
            retention_days=ws.retention_days,
            created_at=ws.created_at,
            member_count=member_count
        )
    )

@router.patch("/{id}", response_model=ApiResponse[WorkspaceResponse])
async def update_workspace(
    id: str,
    req: WorkspaceUpdateRequest,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("admin"))
):
    ws = (await db.execute(select(Workspace).where(Workspace.id == id))).scalar_one_or_none()
    if not ws:
        raise NotFoundError("Workspace")

    if req.name is not None:
        ws.name = req.name.strip()
    if req.retention_days is not None:
        ws.retention_days = req.retention_days

    audit = AuditLog(
        workspace_id=ws.id,
        user_id=membership.user_id,
        action="update_workspace",
        resource_type="workspace",
        resource_id=ws.id,
        metadata_json=req.model_dump(exclude_unset=True)
    )
    db.add(audit)
    await db.commit()
    await db.refresh(ws)

    return ApiResponse(
        data=WorkspaceResponse(
            id=ws.id,
            name=ws.name,
            owner_id=ws.owner_id,
            role=membership.role,
            retention_days=ws.retention_days,
            created_at=ws.created_at
        )
    )

@router.delete("/{id}", response_model=ApiResponse[dict])
async def delete_workspace(
    id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("owner"))
):
    ws = (await db.execute(select(Workspace).where(Workspace.id == id))).scalar_one_or_none()
    if not ws:
        raise NotFoundError("Workspace")

    # Remove workspace-scoped rows explicitly. SQLite does not enforce FK cascades
    # on every connection, and leftover membership rows break primary-workspace lookups.
    dataset_ids = select(Dataset.id).where(Dataset.workspace_id == id)
    await db.execute(delete(QueryHistory).where(QueryHistory.workspace_id == id))
    await db.execute(delete(Job).where(Job.workspace_id == id))
    await db.execute(delete(Report).where(Report.workspace_id == id))
    await db.execute(delete(Chart).where(Chart.workspace_id == id))
    await db.execute(delete(Dashboard).where(Dashboard.workspace_id == id))
    await db.execute(delete(DatasetVersion).where(DatasetVersion.dataset_id.in_(dataset_ids)))
    await db.execute(delete(Dataset).where(Dataset.workspace_id == id))
    await db.execute(delete(UsageEvent).where(UsageEvent.workspace_id == id))
    await db.execute(delete(AuditLog).where(AuditLog.workspace_id == id))
    await db.execute(delete(WorkspaceMember).where(WorkspaceMember.workspace_id == id))
    await db.delete(ws)
    await db.commit()

    return ApiResponse(data={"message": "Workspace deleted successfully"})

@router.get("/{id}/members", response_model=ApiResponse[List[WorkspaceMemberResponse]])
async def list_members(
    id: str,
    db: AsyncSession = Depends(get_db),
    _ = Depends(require_workspace_role("viewer"))
):
    stmt = (
        select(WorkspaceMember, User.name, User.email)
        .join(User, WorkspaceMember.user_id == User.id)
        .where(WorkspaceMember.workspace_id == id)
        .order_by(WorkspaceMember.id.asc())
    )
    rows = (await db.execute(stmt)).all()
    members = [
        WorkspaceMemberResponse(
            id=m.id,
            user_id=m.user_id,
            name=name,
            email=email,
            role=m.role
        )
        for m, name, email in rows
    ]
    return ApiResponse(data=members)

@router.post("/{id}/members", response_model=ApiResponse[WorkspaceMemberResponse], status_code=status.HTTP_201_CREATED)
async def add_member(
    id: str,
    req: AddMemberRequest,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("admin"))
):
    user_stmt = select(User).where(User.email == req.email.lower().strip())
    target_user = (await db.execute(user_stmt)).scalar_one_or_none()
    if not target_user:
        raise NotFoundError("User", f"No user registered with email {req.email}")

    existing_stmt = select(WorkspaceMember).where(
        WorkspaceMember.workspace_id == id,
        WorkspaceMember.user_id == target_user.id
    )
    existing = (await db.execute(existing_stmt)).scalar_one_or_none()
    if existing:
        raise ValidationError("User is already a member of this workspace")

    new_member = WorkspaceMember(
        workspace_id=id,
        user_id=target_user.id,
        role=req.role
    )
    db.add(new_member)

    audit = AuditLog(
        workspace_id=id,
        user_id=membership.user_id,
        action="add_member",
        resource_type="workspace_member",
        resource_id=target_user.id,
        metadata_json={"email": target_user.email, "role": req.role}
    )
    db.add(audit)
    await db.commit()
    await db.refresh(new_member)

    return ApiResponse(
        data=WorkspaceMemberResponse(
            id=new_member.id,
            user_id=target_user.id,
            name=target_user.name,
            email=target_user.email,
            role=new_member.role
        )
    )

@router.patch("/{id}/members/{user_id}", response_model=ApiResponse[WorkspaceMemberResponse])
async def update_member_role(
    id: str,
    user_id: str,
    req: UpdateMemberRoleRequest,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("admin"))
):
    target_stmt = select(WorkspaceMember).where(
        WorkspaceMember.workspace_id == id,
        WorkspaceMember.user_id == user_id
    )
    target = (await db.execute(target_stmt)).scalar_one_or_none()
    if not target:
        raise NotFoundError("Workspace member")

    # Only owners can promote someone to owner or modify an owner
    if (req.role == "owner" or target.role == "owner") and membership.role != "owner":
        raise ForbiddenError("Only workspace owner can change owner permissions")

    target.role = req.role

    audit = AuditLog(
        workspace_id=id,
        user_id=membership.user_id,
        action="update_member_role",
        resource_type="workspace_member",
        resource_id=user_id,
        metadata_json={"new_role": req.role}
    )
    db.add(audit)
    await db.commit()
    await db.refresh(target)

    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one()

    return ApiResponse(
        data=WorkspaceMemberResponse(
            id=target.id,
            user_id=target.user_id,
            name=user.name,
            email=user.email,
            role=target.role
        )
    )

@router.delete("/{id}/members/{user_id}", response_model=ApiResponse[dict])
async def remove_member(
    id: str,
    user_id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("admin"))
):
    target_stmt = select(WorkspaceMember).where(
        WorkspaceMember.workspace_id == id,
        WorkspaceMember.user_id == user_id
    )
    target = (await db.execute(target_stmt)).scalar_one_or_none()
    if not target:
        raise NotFoundError("Workspace member")

    if target.role == "owner":
        raise ForbiddenError("Cannot remove the workspace owner")

    audit = AuditLog(
        workspace_id=id,
        user_id=membership.user_id,
        action="remove_member",
        resource_type="workspace_member",
        resource_id=user_id
    )
    db.add(audit)
    await db.delete(target)
    await db.commit()

    return ApiResponse(data={"message": "Member removed successfully"})
