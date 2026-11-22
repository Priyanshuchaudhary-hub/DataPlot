from typing import Optional, Callable
from fastapi import Request, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.core.security import decode_access_token, verify_csrf_token
from app.core.errors import UnauthorizedError, ForbiddenError, NotFoundError
from app.models.models import User, Workspace, WorkspaceMember, Dataset

ROLE_HIERARCHY = {
    "owner": 4,
    "admin": 3,
    "analyst": 2,
    "viewer": 1,
}

async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db)
) -> User:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header.split(" ", 1)[1]

    if not token:
        raise UnauthorizedError("Authentication token is missing")

    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        raise UnauthorizedError("Invalid or expired authentication token")

    user_id = payload["sub"]
    stmt = select(User).where(User.id == user_id, User.is_active == True)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user:
        raise UnauthorizedError("User account not found or disabled")

    return user

async def get_current_user_optional(
    request: Request,
    db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    try:
        return await get_current_user(request, db)
    except Exception:
        return None

def verify_csrf(request: Request):
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        # Allow Bearer token authorization in API clients / tests without CSRF cookie
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            return
        
        csrf_header = request.headers.get("X-CSRF-Token")
        csrf_cookie = request.cookies.get("csrf_token")
        if not verify_csrf_token(csrf_header, csrf_cookie):
            raise ForbiddenError("Invalid or missing CSRF token")

def require_workspace_role(min_role: str = "viewer") -> Callable:
    min_level = ROLE_HIERARCHY.get(min_role, 1)

    async def _workspace_role_dep(
        request: Request,
        db: AsyncSession = Depends(get_db),
        current_user: User = Depends(get_current_user)
    ) -> WorkspaceMember:
        workspace_id = request.headers.get("X-Workspace-Id") or request.query_params.get("workspace_id")
        
        # Check path parameters for workspace_id or dataset_id
        path_params = request.path_params
        if "workspace_id" in path_params:
            workspace_id = path_params["workspace_id"]
        elif "id" in path_params and "workspaces" in request.url.path:
            workspace_id = path_params["id"]
        elif "dataset_id" in path_params:
            dataset_id = path_params["dataset_id"]
            d_res = await db.execute(select(Dataset).where(Dataset.id == dataset_id))
            dataset = d_res.scalar_one_or_none()
            if not dataset:
                raise NotFoundError("Dataset")
            workspace_id = str(dataset.workspace_id)
        elif "id" in path_params and "datasets" in request.url.path:
            dataset_id = path_params["id"]
            d_res = await db.execute(select(Dataset).where(Dataset.id == dataset_id))
            dataset = d_res.scalar_one_or_none()
            if not dataset:
                raise NotFoundError("Dataset")
            workspace_id = str(dataset.workspace_id)

        if not workspace_id:
            # Fallback: check user's default workspace
            m_res = await db.execute(
                select(WorkspaceMember)
                .where(WorkspaceMember.user_id == current_user.id)
                .order_by(WorkspaceMember.id.asc())
            )
            member = m_res.scalar_one_or_none()
            if not member:
                raise NotFoundError("Workspace")
            workspace_id = str(member.workspace_id)

        # Check membership
        stmt = select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == current_user.id
        )
        res = await db.execute(stmt)
        member = res.scalar_one_or_none()

        if not member:
            # Return 404 (not 403) to avoid leaking existence across tenants
            raise NotFoundError("Workspace")

        user_level = ROLE_HIERARCHY.get(member.role, 0)
        if user_level < min_level:
            raise ForbiddenError(f"Insufficient permissions: requires {min_role} role or higher")

        return member

    return _workspace_role_dep
