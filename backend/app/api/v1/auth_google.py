from fastapi import APIRouter, Depends, Response, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.identity import get_identity_verifier, is_google_auth_available, IdentityVerifier
from app.core.errors import NotFoundError, ValidationError, UnauthorizedError
from app.core.rate_limit import rate_limit
from app.core.security import generate_csrf_token
from app.models.models import User
from app.schemas.common import ApiResponse
from app.schemas.auth import (
    GoogleAuthRequest, GoogleLinkRequest, GoogleUnlinkRequest, SetPasswordRequest,
    GoogleAuthResponse, UserResponse
)
from app.services.auth_service import AuthService, get_user_providers
from app.api.v1.auth import set_auth_cookies

router = APIRouter(prefix="/auth", tags=["auth-google"])

def verify_google_auth_enabled():
    if not is_google_auth_available():
        raise NotFoundError(resource="Endpoint", message="Google authentication is not enabled")

def verify_request_origin(request: Request):
    origin = request.headers.get("origin")
    referer = request.headers.get("referer")
    allowed = settings.cors_origins_list

    if origin:
        normalized_origin = origin.rstrip("/")
        if not any(normalized_origin == allowed_orig.rstrip("/") for allowed_orig in allowed):
            raise UnauthorizedError(message="Forbidden cross-origin request")
    elif referer:
        if not any(referer.startswith(allowed_orig) for allowed_orig in allowed):
            raise UnauthorizedError(message="Forbidden cross-origin referer")

@router.post("/google", response_model=ApiResponse[GoogleAuthResponse])
async def google_auth(
    req: GoogleAuthRequest,
    response: Response,
    request: Request,
    _origin = Depends(verify_request_origin),
    _enabled = Depends(verify_google_auth_enabled),
    _ = Depends(rate_limit("auth:google", max_requests=15, window_seconds=60)),
    db: AsyncSession = Depends(get_db)
):
    verifier: IdentityVerifier = get_identity_verifier()
    user, workspace_id, role, is_new_user, access_token, raw_refresh = await AuthService.handle_google_sign_in(
        db=db,
        verifier=verifier,
        id_token=req.id_token
    )

    csrf_token = generate_csrf_token()
    set_auth_cookies(response, access_token, raw_refresh, csrf_token)

    providers = get_user_providers(user)

    return ApiResponse(
        data=GoogleAuthResponse(
            user=UserResponse.model_validate(user),
            active_workspace_id=workspace_id,
            role=role,
            is_new_user=is_new_user,
            avatar_url=user.avatar_url,
            providers=providers
        )
    )

@router.post("/google/link", response_model=ApiResponse[dict])
async def link_google(
    req: GoogleLinkRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    _enabled = Depends(verify_google_auth_enabled)
):
    verifier: IdentityVerifier = get_identity_verifier()
    await AuthService.link_google(
        db=db,
        verifier=verifier,
        current_user=current_user,
        id_token=req.id_token
    )
    return ApiResponse(data={"message": "Google account successfully linked"})

@router.delete("/google/link", response_model=ApiResponse[dict])
async def unlink_google(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    _enabled = Depends(verify_google_auth_enabled)
):
    verifier: IdentityVerifier = get_identity_verifier()
    
    # Try reading optional id_token from body or header if provided
    id_token = None
    try:
        body = await request.json()
        if isinstance(body, dict):
            id_token = body.get("id_token")
    except Exception:
        pass

    await AuthService.unlink_google(
        db=db,
        verifier=verifier,
        current_user=current_user,
        id_token=id_token
    )
    return ApiResponse(data={"message": "Google account successfully unlinked"})

@router.post("/password/set", response_model=ApiResponse[dict])
async def set_password_with_google(
    req: SetPasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    verifier: IdentityVerifier = get_identity_verifier()
    await AuthService.set_password_with_google_reauth(
        db=db,
        verifier=verifier,
        current_user=current_user,
        id_token=req.id_token,
        new_password=req.password
    )
    return ApiResponse(data={"message": "Password successfully created"})
