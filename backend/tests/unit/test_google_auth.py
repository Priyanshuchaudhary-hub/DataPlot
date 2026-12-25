import time
import json
import base64
import pytest
from contextlib import asynccontextmanager
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import select

from app.core.database import Base
from app.core.config import settings
from app.core.identity import (
    FakeIdentityVerifier,
    InvalidGoogleTokenError,
    DomainNotAllowedError,
    AuthProviderUnavailableError,
    set_identity_verifier,
)
from app.core.errors import UnauthorizedError, ValidationError, AccountDisabledError
from app.core.security import hash_password, verify_password
from app.models.models import User, Workspace, WorkspaceMember, AuditLog, RefreshToken
from app.services.auth_service import AuthService, get_user_providers

@asynccontextmanager
async def get_test_db():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with async_session() as session:
        yield session

    await engine.dispose()

@pytest.fixture
def fake_verifier():
    verifier = FakeIdentityVerifier()
    set_identity_verifier(verifier)
    return verifier

def make_token_claims(
    uid: str = "google-uid-123",
    email: str = "alice@example.com",
    email_verified: bool = True,
    name: str = "Alice Google",
    picture: str = "https://lh3.googleusercontent.com/photo.jpg",
    sign_in_provider: str = "google.com",
    aud: str = None,
    auth_time: int = None,
    exp: int = None,
    revoked: bool = False,
    expired: bool = False,
):
    now = int(time.time())
    target_aud = aud if aud is not None else (settings.FIREBASE_PROJECT_ID or "dataplot-49fc3")
    claims = {
        "uid": uid,
        "sub": uid,
        "email": email,
        "email_verified": email_verified,
        "name": name,
        "picture": picture,
        "aud": target_aud,
        "firebase": {"sign_in_provider": sign_in_provider},
        "auth_time": auth_time if auth_time is not None else now,
        "exp": exp if exp is not None else now + 3600,
        "revoked": revoked,
        "expired": expired,
    }
    return json.dumps(claims)

@pytest.mark.asyncio
async def test_valid_token_creates_user_and_personal_workspace(fake_verifier):
    async with get_test_db() as test_db:
        token = make_token_claims(uid="uid-alice-1", email="alice@test.com", name="Alice Wonderland")
        
        user, ws_id, role, is_new, access_token, refresh_token = await AuthService.handle_google_sign_in(
            test_db, fake_verifier, token
        )

        assert is_new is True
        assert user.email == "alice@test.com"
        assert user.name == "Alice Wonderland"
        assert user.firebase_uid == "uid-alice-1"
        assert user.password_hash is None
        assert user.email_verified is True
        assert user.avatar_url == "https://lh3.googleusercontent.com/photo.jpg"
        assert role == "owner"
        assert ws_id is not None
        assert access_token is not None
        assert refresh_token is not None

        # Verify workspace created in DB
        ws_stmt = select(Workspace).where(Workspace.id == ws_id)
        ws = (await test_db.execute(ws_stmt)).scalar_one_or_none()
        assert ws is not None
        assert ws.owner_id == user.id
        assert "Alice Wonderland" in ws.name

@pytest.mark.asyncio
async def test_second_login_reuses_user_without_duplicates(fake_verifier):
    async with get_test_db() as test_db:
        token = make_token_claims(uid="uid-bob-1", email="bob@test.com", name="Bob Initial")
        
        # 1st sign in
        user1, ws_id1, role1, is_new1, _, _ = await AuthService.handle_google_sign_in(
            test_db, fake_verifier, token
        )
        assert is_new1 is True

        # 2nd sign in with updated photo and name
        token_update = make_token_claims(
            uid="uid-bob-1",
            email="bob@test.com",
            name="Bob Updated",
            picture="https://new-photo.jpg"
        )
        user2, ws_id2, role2, is_new2, _, _ = await AuthService.handle_google_sign_in(
            test_db, fake_verifier, token_update
        )

        assert is_new2 is False
        assert user2.id == user1.id
        assert user2.avatar_url == "https://new-photo.jpg"
        assert ws_id2 == ws_id1

        # Verify only 1 user exists in DB
        users_stmt = select(User).where(User.email == "bob@test.com")
        all_users = (await test_db.execute(users_stmt)).scalars().all()
        assert len(all_users) == 1

@pytest.mark.asyncio
async def test_email_match_links_existing_password_account(fake_verifier):
    async with get_test_db() as test_db:
        # Existing user with password
        local_user = User(
            name="Charlie Local",
            email="charlie@test.com",
            password_hash=hash_password("SuperSecret123!"),
            email_verified=True,
            is_active=True
        )
        test_db.add(local_user)
        await test_db.flush()

        token = make_token_claims(uid="uid-charlie-google", email="charlie@test.com", name="Charlie Google")
        user, ws_id, role, is_new, _, _ = await AuthService.handle_google_sign_in(
            test_db, fake_verifier, token
        )

        assert is_new is False
        assert user.id == local_user.id
        assert user.firebase_uid == "uid-charlie-google"
        assert user.password_hash is not None  # Password preserved!
        providers = get_user_providers(user)
        assert "password" in providers
        assert "google" in providers

@pytest.mark.asyncio
async def test_unverified_email_rejected(fake_verifier):
    async with get_test_db() as test_db:
        token = make_token_claims(email_verified=False)
        with pytest.raises(InvalidGoogleTokenError) as exc_info:
            await AuthService.handle_google_sign_in(test_db, fake_verifier, token)
        assert "not verified" in str(exc_info.value).lower()

@pytest.mark.asyncio
async def test_wrong_provider_rejected(fake_verifier):
    async with get_test_db() as test_db:
        token = make_token_claims(sign_in_provider="facebook.com")
        with pytest.raises(InvalidGoogleTokenError) as exc_info:
            await AuthService.handle_google_sign_in(test_db, fake_verifier, token)
        assert "google.com" in str(exc_info.value).lower()

@pytest.mark.asyncio
async def test_wrong_audience_rejected(fake_verifier):
    async with get_test_db() as test_db:
        old_aud = settings.FIREBASE_PROJECT_ID
        settings.FIREBASE_PROJECT_ID = "datapilot-ai"
        try:
            token = make_token_claims(aud="malicious-project-id")
            with pytest.raises(InvalidGoogleTokenError) as exc_info:
                await AuthService.handle_google_sign_in(test_db, fake_verifier, token)
            assert "audience mismatch" in str(exc_info.value).lower()
        finally:
            settings.FIREBASE_PROJECT_ID = old_aud

@pytest.mark.asyncio
async def test_expired_token_rejected(fake_verifier):
    async with get_test_db() as test_db:
        token = make_token_claims(expired=True)
        with pytest.raises(InvalidGoogleTokenError) as exc_info:
            await AuthService.handle_google_sign_in(test_db, fake_verifier, token)
        assert "expired" in str(exc_info.value).lower()

@pytest.mark.asyncio
async def test_revoked_token_rejected(fake_verifier):
    async with get_test_db() as test_db:
        token = make_token_claims(revoked=True)
        with pytest.raises(InvalidGoogleTokenError) as exc_info:
            await AuthService.handle_google_sign_in(test_db, fake_verifier, token)
        assert "revoked" in str(exc_info.value).lower()

@pytest.mark.asyncio
async def test_disallowed_domain_rejected(fake_verifier):
    async with get_test_db() as test_db:
        old_domains = settings.GOOGLE_ALLOWED_EMAIL_DOMAINS
        settings.GOOGLE_ALLOWED_EMAIL_DOMAINS = "company.com,partner.org"
        try:
            token = make_token_claims(email="hacker@evil.com")
            with pytest.raises(DomainNotAllowedError):
                await AuthService.handle_google_sign_in(test_db, fake_verifier, token)
        finally:
            settings.GOOGLE_ALLOWED_EMAIL_DOMAINS = old_domains

@pytest.mark.asyncio
async def test_google_only_user_cannot_password_login(fake_verifier):
    async with get_test_db() as test_db:
        # Create Google-only user
        token = make_token_claims(uid="uid-google-only", email="googleonly@test.com")
        user, _, _, _, _, _ = await AuthService.handle_google_sign_in(test_db, fake_verifier, token)
        assert user.password_hash is None

        # Verify password is not set
        assert not user.password_hash

@pytest.mark.asyncio
async def test_unlink_blocked_without_password(fake_verifier):
    async with get_test_db() as test_db:
        token = make_token_claims(uid="uid-no-pass", email="nopass@test.com")
        user, _, _, _, _, _ = await AuthService.handle_google_sign_in(test_db, fake_verifier, token)

        # Attempt unlink without setting password first
        with pytest.raises(ValidationError) as exc_info:
            await AuthService.unlink_google(test_db, fake_verifier, user)
        assert "without setting an account password" in str(exc_info.value).lower()

@pytest.mark.asyncio
async def test_stale_auth_time_blocks_link_and_set_password(fake_verifier):
    async with get_test_db() as test_db:
        user = User(
            name="Diana",
            email="diana@test.com",
            password_hash=hash_password("Pass12345!"),
            is_active=True
        )
        test_db.add(user)
        await test_db.flush()

        # Token with auth_time 10 minutes ago (> 300s)
        stale_time = int(time.time()) - 600
        stale_token = make_token_claims(uid="uid-diana-stale", email="diana@test.com", auth_time=stale_time)

        with pytest.raises(InvalidGoogleTokenError) as exc_info:
            await AuthService.link_google(test_db, fake_verifier, user, stale_token)
        assert "recent authentication required" in str(exc_info.value).lower()

@pytest.mark.asyncio
async def test_disabled_user_rejected(fake_verifier):
    async with get_test_db() as test_db:
        disabled_user = User(
            name="Disabled Dave",
            email="dave@test.com",
            firebase_uid="uid-dave-disabled",
            is_active=False
        )
        test_db.add(disabled_user)
        await test_db.commit()

        token = make_token_claims(uid="uid-dave-disabled", email="dave@test.com")
        with pytest.raises(AccountDisabledError):
            await AuthService.handle_google_sign_in(test_db, fake_verifier, token)

@pytest.mark.asyncio
async def test_tenant_isolation_for_google_created_users(fake_verifier):
    async with get_test_db() as test_db:
        token_user_a = make_token_claims(uid="uid-tenant-a", email="tenant_a@test.com", name="Tenant A")
        token_user_b = make_token_claims(uid="uid-tenant-b", email="tenant_b@test.com", name="Tenant B")

        user_a, ws_a, _, _, _, _ = await AuthService.handle_google_sign_in(test_db, fake_verifier, token_user_a)
        user_b, ws_b, _, _, _, _ = await AuthService.handle_google_sign_in(test_db, fake_verifier, token_user_b)

        assert ws_a != ws_b
        assert user_a.id != user_b.id

        # User A is member only in Workspace A
        m_a = (await test_db.execute(select(WorkspaceMember).where(WorkspaceMember.user_id == user_a.id))).scalars().all()
        assert len(m_a) == 1
        assert m_a[0].workspace_id == ws_a

        # User B is member only in Workspace B
        m_b = (await test_db.execute(select(WorkspaceMember).where(WorkspaceMember.user_id == user_b.id))).scalars().all()
        assert len(m_b) == 1
        assert m_b[0].workspace_id == ws_b

@pytest.mark.asyncio
async def test_unverified_account_reset_anti_takeover(fake_verifier):
    """
    G4 Anti-Takeover rule:
    If existing local user matches email but was NEVER verified,
    Google sign-in must link firebase_uid, NULL the password_hash,
    revoke existing refresh tokens, and audit google_link_unverified_account_reset.
    """
    async with get_test_db() as test_db:
        pre_registered_user = User(
            name="Target Victim",
            email="victim@example.com",
            password_hash=hash_password("AttackerPassword123!"),
            email_verified=False,
            is_active=True
        )
        test_db.add(pre_registered_user)
        await test_db.flush()

        from datetime import datetime, timezone, timedelta
        # Existing active refresh token from attacker session
        active_token = RefreshToken(
            user_id=pre_registered_user.id,
            token_hash="hash-of-active-token",
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            revoked_at=None
        )
        test_db.add(active_token)
        await test_db.commit()

        # Real owner signs in with verified Google email
        google_token = make_token_claims(
            uid="legit-google-uid-victim",
            email="victim@example.com",
            email_verified=True,
            name="Victim Real Name"
        )

        user, ws_id, role, is_new, access_token, refresh = await AuthService.handle_google_sign_in(
            test_db, fake_verifier, google_token
        )

        assert user.id == pre_registered_user.id
        assert user.firebase_uid == "legit-google-uid-victim"
        assert user.password_hash is None # Must be nulled!
        assert user.email_verified is True

        # Refresh token must be revoked
        refreshed_rt = (await test_db.execute(
            select(RefreshToken).where(RefreshToken.id == active_token.id)
        )).scalar_one()
        assert refreshed_rt.revoked_at is not None

        # Audit log must record google_link_unverified_account_reset
        audit_logs = (await test_db.execute(
            select(AuditLog).where(AuditLog.user_id == user.id)
        )).scalars().all()
        actions = [log.action for log in audit_logs]
        assert "google_link_unverified_account_reset" in actions

@pytest.mark.asyncio
async def test_provider_unavailable_503_mapping(fake_verifier):
    """
    G3: Network/public cert fetch failure must map to 503 AUTH_PROVIDER_UNAVAILABLE.
    """
    async with get_test_db() as test_db:
        fake_verifier.simulate_unavailable = True
        token = make_token_claims(uid="uid-fail", email="fail@test.com")

        with pytest.raises(AuthProviderUnavailableError) as exc_info:
            await AuthService.handle_google_sign_in(test_db, fake_verifier, token)

        assert exc_info.value.status_code == 503
        assert exc_info.value.code == "AUTH_PROVIDER_UNAVAILABLE"

