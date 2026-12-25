import pytest
import pytest_asyncio
import time
import json
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.core.config import settings
from app.core.database import async_engine, Base
from app.core.identity import FakeIdentityVerifier, set_identity_verifier

@pytest_asyncio.fixture(autouse=True)
async def ensure_database_schema():
    # ASGITransport does not run the app lifespan, so create tables explicitly.
    async with async_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield

@pytest.fixture
def fake_verifier():
    verifier = FakeIdentityVerifier()
    set_identity_verifier(verifier)
    return verifier

def make_test_token(uid="sec-uid-1", email="sec@test.com"):
    return json.dumps({
        "uid": uid,
        "sub": uid,
        "email": email,
        "email_verified": True,
        "name": "Security User",
        "aud": settings.FIREBASE_PROJECT_ID or "datapilot-ai",
        "firebase": {"sign_in_provider": "google.com"},
        "auth_time": int(time.time()),
        "exp": int(time.time()) + 3600
    })

@pytest.mark.asyncio
async def test_google_auth_disabled_feature_flag_returns_404(fake_verifier):
    old_flag = settings.GOOGLE_AUTH_ENABLED
    settings.GOOGLE_AUTH_ENABLED = False
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.post("/api/v1/auth/google", json={"id_token": "mock-token-xyz"})
            assert resp.status_code == 404
            assert "not enabled" in resp.text.lower()
    finally:
        settings.GOOGLE_AUTH_ENABLED = old_flag

@pytest.mark.asyncio
async def test_token_string_never_in_error_response(fake_verifier):
    sensitive_token = "SECRET_TOKEN_DO_NOT_LEAK_999888777"
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post("/api/v1/auth/google", json={"id_token": sensitive_token})
        assert resp.status_code == 401
        assert sensitive_token not in resp.text

@pytest.mark.asyncio
async def test_rate_limiting_on_google_endpoint(fake_verifier):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Trigger requests in rapid succession
        status_codes = []
        for _ in range(18):
            resp = await client.post(
                "/api/v1/auth/google",
                json={"id_token": "test-rate-limit-token"},
                headers={"X-Forwarded-For": "192.168.1.100"}
            )
            status_codes.append(resp.status_code)

        # Rate limiter is 15 requests/minute; at least one of the 18 calls should receive 429
        assert 429 in status_codes

@pytest.mark.asyncio
async def test_cross_origin_request_rejected(fake_verifier):
    """
    G6: Disallow unauthorized Origin or Referer on POST /api/v1/auth/google
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Evil Origin header
        resp = await client.post(
            "/api/v1/auth/google",
            json={"id_token": make_test_token()},
            headers={"Origin": "https://malicious-attacker.com", "X-Forwarded-For": "10.0.0.1"}
        )
        assert resp.status_code == 401
        assert "cross-origin" in resp.text.lower()

        # Evil Referer header
        resp_ref = await client.post(
            "/api/v1/auth/google",
            json={"id_token": make_test_token()},
            headers={"Referer": "https://malicious-attacker.com/phish", "X-Forwarded-For": "10.0.0.2"}
        )
        assert resp_ref.status_code == 401
        assert "cross-origin" in resp_ref.text.lower()

        # Allowed Origin
        resp_ok = await client.post(
            "/api/v1/auth/google",
            json={"id_token": make_test_token(uid="allowed-uid", email="allowed@test.com")},
            headers={"Origin": "http://localhost:3000", "X-Forwarded-For": "10.0.0.3"}
        )
        assert resp_ok.status_code == 200

@pytest.mark.asyncio
async def test_get_auth_providers_public_endpoint(fake_verifier):
    """
    G2 & G6: GET /api/v1/auth/providers returns public provider availability
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/api/v1/auth/providers")
        assert resp.status_code == 200
        data = resp.json()["data"]
        assert data["password"] is True
        assert "google" in data
        assert "firebase_project_id" in data

