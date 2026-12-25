from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Response, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    hash_password, verify_password, hash_token,
    create_access_token, generate_refresh_token, generate_csrf_token
)
from app.core.deps import get_current_user
from app.core.errors import AppError, UnauthorizedError, ValidationError
from app.core.rate_limit import rate_limit
from app.models.models import User, RefreshToken, Workspace, WorkspaceMember, AuditLog
from app.core.identity import is_google_auth_available
from app.schemas.common import ApiResponse
from app.schemas.auth import (
    UserRegisterRequest, UserLoginRequest, UserResponse, MeResponse, CSRFResponse,
    AuthProvidersResponse
)

router = APIRouter(prefix="/auth", tags=["auth"])

def set_auth_cookies(response: Response, access_token: str, refresh_token: str, csrf_token: str):
    is_prod = settings.APP_ENV == "production"
    # Access token
    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        secure=is_prod,
        samesite="lax",
        max_age=settings.ACCESS_TOKEN_MINUTES * 60,
        path="/"
    )
    # Refresh token
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=is_prod,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_DAYS * 86400,
        path="/"
    )
    # CSRF cookie (readable by JS to include in X-CSRF-Token header)
    response.set_cookie(
        key="csrf_token",
        value=csrf_token,
        httponly=False,
        secure=is_prod,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_DAYS * 86400,
        path="/"
    )

def clear_auth_cookies(response: Response):
    response.delete_cookie(key="access_token", path="/")
    response.delete_cookie(key="refresh_token", path="/")
    response.delete_cookie(key="csrf_token", path="/")

@router.get("/csrf", response_model=ApiResponse[CSRFResponse])
async def get_csrf_token(response: Response):
    token = generate_csrf_token()
    is_prod = settings.APP_ENV == "production"
    response.set_cookie(
        key="csrf_token",
        value=token,
        httponly=False,
        secure=is_prod,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_DAYS * 86400,
        path="/"
    )
    return ApiResponse(data=CSRFResponse(csrf_token=token))

@router.get("/providers", response_model=ApiResponse[AuthProvidersResponse])
async def get_auth_providers():
    google_available = is_google_auth_available()
    return ApiResponse(
        data=AuthProvidersResponse(
            password=True,
            google=google_available,
            firebase_project_id=settings.FIREBASE_PROJECT_ID or None
        )
    )

@router.post("/register", response_model=ApiResponse[MeResponse], status_code=status.HTTP_201_CREATED)
async def register(
    req: UserRegisterRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
    _ = Depends(rate_limit("auth:register", max_requests=10, window_seconds=60))
):
    # Check existing user
    stmt = select(User).where(User.email == req.email.lower().strip())
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing:
        raise ValidationError("An account with this email already exists")

    new_user = User(
        name=req.name.strip(),
        email=req.email.lower().strip(),
        password_hash=hash_password(req.password),
        email_verified=False,
        is_active=True
    )
    db.add(new_user)
    await db.flush()

    # Create default Personal workspace
    workspace = Workspace(
        name=f"{new_user.name}'s Workspace",
        owner_id=new_user.id
    )
    db.add(workspace)
    await db.flush()

    # Add user as owner
    member = WorkspaceMember(
        workspace_id=workspace.id,
        user_id=new_user.id,
        role="owner"
    )
    db.add(member)

    # Issue tokens
    raw_refresh = generate_refresh_token()
    token_rec = RefreshToken(
        user_id=new_user.id,
        token_hash=hash_token(raw_refresh),
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_DAYS)
    )
    db.add(token_rec)

    # Audit log
    audit = AuditLog(
        workspace_id=workspace.id,
        user_id=new_user.id,
        action="register",
        resource_type="user",
        resource_id=new_user.id,
        metadata_json={"email": new_user.email}
    )
    db.add(audit)
    await db.commit()
    await db.refresh(new_user)

    access_token = create_access_token(new_user.id, new_user.email, role_hint="owner")
    csrf_token = generate_csrf_token()
    set_auth_cookies(response, access_token, raw_refresh, csrf_token)

    return ApiResponse(
        data=MeResponse(
            user=UserResponse.model_validate(new_user),
            active_workspace_id=workspace.id,
            role="owner",
            avatar_url=new_user.avatar_url,
            email_verified=new_user.email_verified,
            providers=["password"]
        )
    )

@router.post("/login", response_model=ApiResponse[MeResponse])
async def login(
    req: UserLoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
    _ = Depends(rate_limit("auth:login", max_requests=15, window_seconds=60))
):
    stmt = select(User).where(User.email == req.email.lower().strip(), User.is_active == True)
    user = (await db.execute(stmt)).scalar_one_or_none()
    # Timing-safe password check to prevent timing leaks for Google-only users
    DUMMY_BCRYPT_HASH = "$2b$12$K1dDfvY5uQWnfgjK8i6wvevW65qf9nJk0L1X0g1q6q7k1z0j1q2y6"
    if not user or not user.password_hash:
        verify_password(req.password, DUMMY_BCRYPT_HASH)
        raise UnauthorizedError("Invalid email or password")
    if not verify_password(req.password, user.password_hash):
        raise UnauthorizedError("Invalid email or password")

    # Resolve primary workspace
    m_res = await db.execute(
        select(WorkspaceMember)
        .where(WorkspaceMember.user_id == user.id)
        .order_by(WorkspaceMember.id.asc())
    )
    member = m_res.scalar_one_or_none()
    workspace_id = member.workspace_id if member else None
    role = member.role if member else "viewer"

    raw_refresh = generate_refresh_token()
    token_rec = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(raw_refresh),
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_DAYS)
    )
    db.add(token_rec)

    if workspace_id:
        audit = AuditLog(
            workspace_id=workspace_id,
            user_id=user.id,
            action="login",
            resource_type="user",
            resource_id=user.id
        )
        db.add(audit)

    await db.commit()

    access_token = create_access_token(user.id, user.email, role_hint=role)
    csrf_token = generate_csrf_token()
    set_auth_cookies(response, access_token, raw_refresh, csrf_token)

    providers = []
    if user.password_hash:
        providers.append("password")
    if user.firebase_uid:
        providers.append("google")

    return ApiResponse(
        data=MeResponse(
            user=UserResponse.model_validate(user),
            active_workspace_id=workspace_id,
            role=role,
            avatar_url=user.avatar_url,
            email_verified=user.email_verified,
            providers=providers
        )
    )

@router.post("/refresh", response_model=ApiResponse[MeResponse])
async def refresh_tokens(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db)
):
    refresh_token = request.cookies.get("refresh_token")
    if not refresh_token:
        auth_hdr = request.headers.get("X-Refresh-Token")
        if auth_hdr:
            refresh_token = auth_hdr

    if not refresh_token:
        raise UnauthorizedError("Refresh token missing")

    thash = hash_token(refresh_token)
    stmt = select(RefreshToken).where(
        RefreshToken.token_hash == thash,
        RefreshToken.revoked_at.is_(None)
    )
    rec = (await db.execute(stmt)).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if not rec or rec.expires_at.replace(tzinfo=timezone.utc) < now:
        clear_auth_cookies(response)
        raise UnauthorizedError("Invalid or expired refresh token")

    # Token rotation: revoke old token
    rec.revoked_at = now

    user_stmt = select(User).where(User.id == rec.user_id, User.is_active == True)
    user = (await db.execute(user_stmt)).scalar_one_or_none()
    if not user:
        clear_auth_cookies(response)
        raise UnauthorizedError("User not found")

    # Issue new refresh token
    new_raw_refresh = generate_refresh_token()
    new_rec = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(new_raw_refresh),
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_DAYS)
    )
    db.add(new_rec)

    # Primary workspace
    m_res = await db.execute(
        select(WorkspaceMember)
        .where(WorkspaceMember.user_id == user.id)
        .order_by(WorkspaceMember.id.asc())
    )
    member = m_res.scalar_one_or_none()
    workspace_id = member.workspace_id if member else None
    role = member.role if member else "viewer"

    await db.commit()

    access_token = create_access_token(user.id, user.email, role_hint=role)
    csrf_token = generate_csrf_token()
    set_auth_cookies(response, access_token, new_raw_refresh, csrf_token)

    providers = []
    if user.password_hash:
        providers.append("password")
    if user.firebase_uid:
        providers.append("google")

    return ApiResponse(
        data=MeResponse(
            user=UserResponse.model_validate(user),
            active_workspace_id=workspace_id,
            role=role,
            avatar_url=user.avatar_url,
            email_verified=user.email_verified,
            providers=providers
        )
    )

@router.post("/logout", response_model=ApiResponse[dict])
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db)
):
    refresh_token = request.cookies.get("refresh_token")
    if refresh_token:
        thash = hash_token(refresh_token)
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.token_hash == thash)
            .values(revoked_at=datetime.now(timezone.utc))
        )
        await db.commit()

    clear_auth_cookies(response)
    return ApiResponse(data={"message": "Logged out successfully"})

@router.get("/me", response_model=ApiResponse[MeResponse])
async def get_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    m_res = await db.execute(
        select(WorkspaceMember)
        .where(WorkspaceMember.user_id == current_user.id)
        .order_by(WorkspaceMember.id.asc())
    )
    member = m_res.scalar_one_or_none()
    workspace_id = member.workspace_id if member else None
    role = member.role if member else "viewer"

    providers = []
    if current_user.password_hash:
        providers.append("password")
    if current_user.firebase_uid:
        providers.append("google")

    return ApiResponse(
        data=MeResponse(
            user=UserResponse.model_validate(current_user),
            active_workspace_id=workspace_id,
            role=role,
            avatar_url=current_user.avatar_url,
            email_verified=current_user.email_verified,
            providers=providers
        )
    )
