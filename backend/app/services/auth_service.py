import hashlib
from datetime import datetime, timezone, timedelta
from typing import Optional, Tuple, List
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from app.core.config import settings
from app.core.security import hash_password, verify_password, hash_token, generate_refresh_token, create_access_token
from app.core.identity import IdentityVerifier, VerifiedClaims, InvalidGoogleTokenError
from app.core.errors import UnauthorizedError, ValidationError, ForbiddenError, AccountDisabledError
from app.core.logging import logger
from app.models.models import User, RefreshToken, Workspace, WorkspaceMember, AuditLog
from app.schemas.auth import GoogleAuthResponse, UserResponse

def get_user_providers(user: User) -> List[str]:
    providers = []
    if user.password_hash:
        providers.append("password")
    if user.firebase_uid:
        providers.append("google")
    return providers

def hash_user_id(user_id: str) -> str:
    return hashlib.sha256(user_id.encode()).hexdigest()[:12]

class AuthService:
    @staticmethod
    async def get_user_primary_workspace(db: AsyncSession, user_id: str) -> Tuple[Optional[str], str]:
        m_res = await db.execute(
            select(WorkspaceMember)
            .where(WorkspaceMember.user_id == user_id)
            .order_by(WorkspaceMember.id.asc())
        )
        member = m_res.scalar_one_or_none()
        workspace_id = member.workspace_id if member else None
        role = member.role if member else "viewer"
        return workspace_id, role

    @staticmethod
    async def create_session(db: AsyncSession, user: User, workspace_id: Optional[str] = None, role: str = "viewer") -> Tuple[str, str]:
        raw_refresh = generate_refresh_token()
        token_rec = RefreshToken(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_DAYS)
        )
        db.add(token_rec)
        await db.commit()

        access_token = create_access_token(user.id, user.email, role_hint=role)
        return access_token, raw_refresh

    @classmethod
    async def handle_google_sign_in(
        cls,
        db: AsyncSession,
        verifier: IdentityVerifier,
        id_token: str
    ) -> Tuple[User, Optional[str], str, bool, str, str]:
        """
        G3. Matching and linking rules.
        Returns: (user, workspace_id, role, is_new_user, access_token, raw_refresh)
        """
        try:
            claims: VerifiedClaims = await verifier.verify_token(id_token, require_fresh=False)
        except Exception as e:
            logger.warning("Google sign-in token rejected")
            raise

        now = datetime.now(timezone.utc)
        is_new_user = False
        target_user: Optional[User] = None

        # 1. Lookup by firebase_uid
        stmt = select(User).where(User.firebase_uid == claims.uid)
        user_by_uid = (await db.execute(stmt)).scalar_one_or_none()

        if user_by_uid:
            if not user_by_uid.is_active:
                logger.warning(f"Google login rejected: account disabled for hashed_uid={hash_user_id(user_by_uid.id)}")
                workspace_id, _ = await cls.get_user_primary_workspace(db, user_by_uid.id)
                if workspace_id:
                    db.add(AuditLog(
                        workspace_id=workspace_id,
                        user_id=user_by_uid.id,
                        action="google_login_rejected",
                        resource_type="user",
                        resource_id=user_by_uid.id,
                        metadata_json={"reason": "account_disabled"}
                    ))
                    await db.commit()
                raise AccountDisabledError("Your account has been disabled. Please contact support.")

            target_user = user_by_uid
            target_user.last_login_at = now
            if claims.name and not target_user.name:
                target_user.name = claims.name
            if claims.picture:
                target_user.avatar_url = claims.picture
            if claims.email_verified:
                target_user.email_verified = True

            workspace_id, role = await cls.get_user_primary_workspace(db, target_user.id)
            if workspace_id:
                db.add(AuditLog(
                    workspace_id=workspace_id,
                    user_id=target_user.id,
                    action="google_login",
                    resource_type="user",
                    resource_id=target_user.id,
                    metadata_json={"provider": "google.com"}
                ))
            await db.commit()
            await db.refresh(target_user)

        else:
            # 2. Lookup by email to check existing local user
            stmt_email = select(User).where(User.email == claims.email.lower().strip())
            user_by_email = (await db.execute(stmt_email)).scalar_one_or_none()

            if user_by_email:
                if not user_by_email.is_active:
                    logger.warning(f"Google login rejected: account disabled for hashed_uid={hash_user_id(user_by_email.id)}")
                    workspace_id, _ = await cls.get_user_primary_workspace(db, user_by_email.id)
                    if workspace_id:
                        db.add(AuditLog(
                            workspace_id=workspace_id,
                            user_id=user_by_email.id,
                            action="google_login_rejected",
                            resource_type="user",
                            resource_id=user_by_email.id,
                            metadata_json={"reason": "account_disabled"}
                        ))
                        await db.commit()
                    raise AccountDisabledError("Your account has been disabled. Please contact support.")

                # Link Google UID to existing password account
                target_user = user_by_email
                target_user.firebase_uid = claims.uid
                target_user.last_login_at = now
                if claims.picture and not target_user.avatar_url:
                    target_user.avatar_url = claims.picture

                workspace_id, role = await cls.get_user_primary_workspace(db, target_user.id)
                if not workspace_id:
                    personal_workspace = Workspace(
                        name=f"{target_user.name}'s Workspace",
                        owner_id=target_user.id
                    )
                    db.add(personal_workspace)
                    await db.flush()
                    member = WorkspaceMember(
                        workspace_id=personal_workspace.id,
                        user_id=target_user.id,
                        role="owner"
                    )
                    db.add(member)
                    workspace_id = personal_workspace.id
                    role = "owner"

                audit_action = "google_link"
                audit_metadata = {"email": target_user.email, "linked_on_login": True}

                # G4 Anti-Takeover rule: If email was never verified, null password_hash and revoke all refresh tokens
                if not target_user.email_verified:
                    logger.warning(
                        f"Anti-takeover: resetting unverified password account for user_hash={hash_user_id(target_user.id)}"
                    )
                    target_user.password_hash = None
                    target_user.email_verified = True
                    await db.execute(
                        update(RefreshToken)
                        .where(RefreshToken.user_id == target_user.id)
                        .values(revoked_at=now)
                    )
                    audit_action = "google_link_unverified_account_reset"
                    audit_metadata["unverified_account_reset"] = True
                else:
                    target_user.email_verified = True

                if workspace_id:
                    db.add(AuditLog(
                        workspace_id=workspace_id,
                        user_id=target_user.id,
                        action=audit_action,
                        resource_type="user",
                        resource_id=target_user.id,
                        metadata_json=audit_metadata
                    ))
                await db.commit()
                await db.refresh(target_user)

            else:
                # 3. New user creation
                is_new_user = True
                display_name = claims.name.strip() if claims.name else claims.email.split("@")[0]
                target_user = User(
                    name=display_name,
                    email=claims.email.lower().strip(),
                    password_hash=None, # Google-only initially
                    firebase_uid=claims.uid,
                    email_verified=True,
                    avatar_url=claims.picture,
                    last_login_at=now,
                    is_active=True
                )
                db.add(target_user)
                await db.flush()

                # Create personal workspace
                personal_workspace = Workspace(
                    name=f"{target_user.name}'s Workspace",
                    owner_id=target_user.id
                )
                db.add(personal_workspace)
                await db.flush()

                # Add user as owner
                member = WorkspaceMember(
                    workspace_id=personal_workspace.id,
                    user_id=target_user.id,
                    role="owner"
                )
                db.add(member)

                # Audit log
                db.add(AuditLog(
                    workspace_id=personal_workspace.id,
                    user_id=target_user.id,
                    action="google_signup",
                    resource_type="user",
                    resource_id=target_user.id,
                    metadata_json={"email": target_user.email}
                ))

                await db.commit()
                await db.refresh(target_user)
                workspace_id = personal_workspace.id
                role = "owner"

        logger.info(f"Google auth success for user_hash={hash_user_id(target_user.id)} is_new={is_new_user}")
        access_token, raw_refresh = await cls.create_session(db, target_user, workspace_id, role)
        return target_user, workspace_id, role, is_new_user, access_token, raw_refresh

    @classmethod
    async def link_google(
        cls,
        db: AsyncSession,
        verifier: IdentityVerifier,
        current_user: User,
        id_token: str
    ):
        """Link an authenticated account with Google using a fresh token."""
        claims = await verifier.verify_token(id_token, require_fresh=True)

        # Check if already linked to someone else
        stmt = select(User).where(User.firebase_uid == claims.uid)
        existing = (await db.execute(stmt)).scalar_one_or_none()
        if existing and existing.id != current_user.id:
            raise ValidationError("This Google account is already linked to another DataPilot account.")

        current_user.firebase_uid = claims.uid
        current_user.email_verified = True
        if claims.picture and not current_user.avatar_url:
            current_user.avatar_url = claims.picture

        workspace_id, _ = await cls.get_user_primary_workspace(db, current_user.id)
        if workspace_id:
            db.add(AuditLog(
                workspace_id=workspace_id,
                user_id=current_user.id,
                action="google_link",
                resource_type="user",
                resource_id=current_user.id,
                metadata_json={"provider": "google.com"}
            ))
        await db.commit()
        await db.refresh(current_user)
        logger.info(f"Google account linked for user_hash={hash_user_id(current_user.id)}")

    @classmethod
    async def unlink_google(
        cls,
        db: AsyncSession,
        verifier: IdentityVerifier,
        current_user: User,
        id_token: Optional[str] = None
    ):
        """Unlink Google account; allowed only if user has a password set."""
        if not current_user.password_hash:
            raise ValidationError("You cannot unlink Google without setting an account password first.")

        if not current_user.firebase_uid:
            raise ValidationError("No Google account is currently linked.")

        if id_token:
            # If fresh token provided, verify it
            await verifier.verify_token(id_token, require_fresh=True)

        current_user.firebase_uid = None
        workspace_id, _ = await cls.get_user_primary_workspace(db, current_user.id)
        if workspace_id:
            db.add(AuditLog(
                workspace_id=workspace_id,
                user_id=current_user.id,
                action="google_unlink",
                resource_type="user",
                resource_id=current_user.id,
                metadata_json={"provider": "google.com"}
            ))
        await db.commit()
        await db.refresh(current_user)
        logger.info(f"Google account unlinked for user_hash={hash_user_id(current_user.id)}")

    @classmethod
    async def set_password_with_google_reauth(
        cls,
        db: AsyncSession,
        verifier: IdentityVerifier,
        current_user: User,
        id_token: str,
        new_password: str
    ):
        """Set a password for a Google-only user, requiring fresh Google re-authentication."""
        claims = await verifier.verify_token(id_token, require_fresh=True)

        # Ensure claims match current user
        if claims.uid != current_user.firebase_uid and claims.email.lower() != current_user.email.lower():
            raise UnauthorizedError("Re-authentication does not match the active user account.")

        current_user.password_hash = hash_password(new_password)
        workspace_id, _ = await cls.get_user_primary_workspace(db, current_user.id)
        if workspace_id:
            db.add(AuditLog(
                workspace_id=workspace_id,
                user_id=current_user.id,
                action="password_set",
                resource_type="user",
                resource_id=current_user.id,
                metadata_json={"method": "google_reauth"}
            ))
        await db.commit()
        await db.refresh(current_user)
        logger.info(f"Password set via Google reauth for user_hash={hash_user_id(current_user.id)}")
