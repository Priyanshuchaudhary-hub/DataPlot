import os
import time
import asyncio
import base64
import json
import hashlib
from typing import Optional, Dict, Any, List
from abc import ABC, abstractmethod
from pydantic import BaseModel
from app.core.config import settings
from app.core.logging import logger
from app.core.errors import AppError, UnauthorizedError

class InvalidGoogleTokenError(AppError):
    def __init__(self, message: str = "Invalid Google authentication token"):
        super().__init__(
            code="INVALID_GOOGLE_TOKEN",
            message=message,
            status_code=401
        )

class DomainNotAllowedError(AppError):
    def __init__(self, message: str = "Email domain is not authorized"):
        super().__init__(
            code="DOMAIN_NOT_ALLOWED",
            message=message,
            status_code=403
        )

class AuthProviderUnavailableError(AppError):
    def __init__(self, message: str = "Google authentication service is temporarily unavailable. Please try again."):
        super().__init__(
            code="AUTH_PROVIDER_UNAVAILABLE",
            message=message,
            status_code=503
        )

class VerifiedClaims(BaseModel):
    uid: str
    email: str
    email_verified: bool
    name: Optional[str] = None
    picture: Optional[str] = None
    auth_time: int
    sign_in_provider: str
    raw_claims: Dict[str, Any] = {}

class IdentityVerifier(ABC):
    @abstractmethod
    async def verify_token(self, id_token: str, require_fresh: bool = False) -> VerifiedClaims:
        """Verify an identity token and return validated claims."""
        pass

def validate_claims_common(claims: Dict[str, Any], require_fresh: bool = False, expected_audience: Optional[str] = None) -> VerifiedClaims:
    # 1. Audience verification if expected_audience is set
    aud = claims.get("aud")
    if expected_audience and aud and aud != expected_audience:
        raise InvalidGoogleTokenError(f"Token audience mismatch: expected {expected_audience}, got {aud}")

    # 2. Check provider == 'google.com'
    firebase_meta = claims.get("firebase", {})
    sign_in_provider = firebase_meta.get("sign_in_provider") or claims.get("sign_in_provider")
    if sign_in_provider != "google.com":
        raise InvalidGoogleTokenError("Sign-in provider must be google.com")

    # 3. Email present and email_verified == True
    email = claims.get("email")
    if not email:
        raise InvalidGoogleTokenError("Email missing from token")
    
    email_verified = claims.get("email_verified", False)
    if not email_verified:
        raise InvalidGoogleTokenError("Email is not verified by Google")

    # 4. Allowed domains check
    if settings.GOOGLE_ALLOWED_EMAIL_DOMAINS.strip():
        allowed_domains = [d.strip().lower() for d in settings.GOOGLE_ALLOWED_EMAIL_DOMAINS.split(",") if d.strip()]
        email_domain = email.split("@")[-1].lower() if "@" in email else ""
        if email_domain not in allowed_domains:
            raise DomainNotAllowedError(f"Domain '{email_domain}' is not permitted")

    # 5. Fresh auth check (auth_time within 5 minutes / 300 seconds)
    auth_time = claims.get("auth_time", 0)
    now = int(time.time())
    if require_fresh:
        if not auth_time or (now - auth_time > 300):
            raise InvalidGoogleTokenError("Recent authentication required. Please sign in again.")

    uid = claims.get("uid") or claims.get("sub")
    if not uid:
        raise InvalidGoogleTokenError("Subject UID missing from token")

    return VerifiedClaims(
        uid=uid,
        email=email.lower().strip(),
        email_verified=bool(email_verified),
        name=claims.get("name"),
        picture=claims.get("picture"),
        auth_time=int(auth_time),
        sign_in_provider=str(sign_in_provider),
        raw_claims=claims
    )

def validate_firebase_config() -> bool:
    """
    Validates Firebase configuration settings eagerly at startup or on providers query.
    Masks the security-sensitive emulator as a hard error in production.
    Returns False (Google sign-in disabled) when the project is not configured so the
    rest of the app keeps working with email + password auth.
    """
    if not settings.GOOGLE_AUTH_ENABLED:
        return False

    is_prod = settings.APP_ENV == "production"

    if is_prod and settings.FIREBASE_AUTH_EMULATOR_HOST:
        raise RuntimeError("FIREBASE_AUTH_EMULATOR_HOST is strictly forbidden in production")

    if not settings.FIREBASE_PROJECT_ID and not settings.FIREBASE_AUTH_EMULATOR_HOST:
        logger.warning("FIREBASE_PROJECT_ID is not configured; Google sign-in is disabled")
        return False

    return True

def is_google_auth_available() -> bool:
    if not settings.GOOGLE_AUTH_ENABLED:
        return False
    # Unit/integration tests can inject a deterministic FakeIdentityVerifier.
    if settings.APP_ENV != "production" and isinstance(_verifier_instance, FakeIdentityVerifier):
        return True
    try:
        return bool(validate_firebase_config())
    except Exception:
        return False

FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"

class FirebaseIdentityVerifier(IdentityVerifier):
    """
    Verifies Firebase Auth ID tokens locally against Google's public JWKS endpoint.
    This avoids the firebase-admin dependency (and its ~150MB Google client stack),
    which kept the serverless function bundle above Vercel's size limit.
    """

    def __init__(self):
        self._jwks_client = None
        self._jwks_url: Optional[str] = None

    def _get_jwks_url(self) -> str:
        emulator_host = settings.FIREBASE_AUTH_EMULATOR_HOST
        if emulator_host:
            return f"http://{emulator_host}/securetoken@system.gserviceaccount.com"
        return FIREBASE_JWKS_URL

    def _get_signing_key(self, id_token: str):
        from jwt import PyJWKClient

        url = self._get_jwks_url()
        if self._jwks_client is None or self._jwks_url != url:
            self._jwks_client = PyJWKClient(url, cache_keys=True, lifespan=3600)
            self._jwks_url = url
        return self._jwks_client.get_signing_key_from_jwt(id_token).key

    async def verify_token(self, id_token: str, require_fresh: bool = False) -> VerifiedClaims:
        import jwt
        from jwt import (
            PyJWKClientConnectionError,
            PyJWKClientError,
            ExpiredSignatureError,
            InvalidTokenError,
        )

        if not id_token or not isinstance(id_token, str):
            raise InvalidGoogleTokenError("Google authentication token is missing")

        emulator_host = settings.FIREBASE_AUTH_EMULATOR_HOST
        if emulator_host:
            if settings.APP_ENV == "production":
                raise AuthProviderUnavailableError()
            # Emulator tokens are unsigned; trust the local emulator only outside production.
            claims = self._decode_unverified(id_token)
        else:
            project_id = settings.FIREBASE_PROJECT_ID
            if not project_id:
                raise AuthProviderUnavailableError("Google authentication is not configured")

            try:
                signing_key = await asyncio.to_thread(self._get_signing_key, id_token)
            except PyJWKClientConnectionError:
                raise AuthProviderUnavailableError("Google authentication service is unreachable. Please try again.")
            except PyJWKClientError:
                raise InvalidGoogleTokenError("Failed to verify Google authentication token")

            try:
                claims = jwt.decode(
                    id_token,
                    signing_key,
                    algorithms=["RS256"],
                    audience=project_id,
                    issuer=f"https://securetoken.google.com/{project_id}",
                    options={"require": ["exp", "iat", "aud", "iss", "sub"]},
                )
            except ExpiredSignatureError:
                raise InvalidGoogleTokenError("Google authentication token has expired")
            except InvalidTokenError:
                raise InvalidGoogleTokenError("Failed to verify Google authentication token")

        now = int(time.time())
        if not claims.get("sub"):
            raise InvalidGoogleTokenError("Subject UID missing from token")
        issued_at = claims.get("iat")
        if issued_at is not None and int(issued_at) > now + 60:
            raise InvalidGoogleTokenError("Token issued in the future")
        if claims.get("auth_time") is not None and int(claims["auth_time"]) > now + 60:
            raise InvalidGoogleTokenError("Invalid authentication time")

        return validate_claims_common(
            claims,
            require_fresh=require_fresh,
            expected_audience=settings.FIREBASE_PROJECT_ID or None
        )

    @staticmethod
    def _decode_unverified(id_token: str) -> Dict[str, Any]:
        import jwt
        from jwt import InvalidTokenError

        try:
            return jwt.decode(
                id_token,
                options={"verify_signature": False},
                algorithms=["none", "RS256"],
            )
        except InvalidTokenError:
            raise InvalidGoogleTokenError("Failed to verify Google authentication token")

class FakeIdentityVerifier(IdentityVerifier):
    """
    Deterministic identity verifier for unit tests and local/offline demo.
    Accepts predefined mock tokens or synthetic tokens encoded as JSON.
    """
    def __init__(self):
        self.mock_tokens: Dict[str, Dict[str, Any]] = {}
        self.simulate_unavailable: bool = False

    def register_token(self, token: str, claims: Dict[str, Any]):
        self.mock_tokens[token] = claims

    async def verify_token(self, id_token: str, require_fresh: bool = False) -> VerifiedClaims:
        if self.simulate_unavailable:
            raise AuthProviderUnavailableError("Simulated provider network failure")

        claims: Optional[Dict[str, Any]] = None
        if id_token in self.mock_tokens:
            claims = self.mock_tokens[id_token]
        else:
            try:
                stripped = id_token.strip()
                if stripped.startswith("{"):
                    claims = json.loads(stripped)
                elif stripped.count(".") == 2:
                    parts = stripped.split(".")
                    payload = parts[1]
                    payload += "=" * ((4 - len(payload) % 4) % 4)
                    claims = json.loads(base64.urlsafe_b64decode(payload).decode("utf-8"))
                else:
                    decoded = base64.b64decode(stripped).decode()
                    claims = json.loads(decoded)
            except Exception:
                raise InvalidGoogleTokenError("Invalid token format for FakeIdentityVerifier")

        if not claims:
            raise InvalidGoogleTokenError("Token not found or invalid")

        if claims.get("unavailable"):
            raise AuthProviderUnavailableError("Simulated provider outage")
        if claims.get("revoked"):
            raise InvalidGoogleTokenError("Google authentication token has been revoked")
        if claims.get("expired"):
            raise InvalidGoogleTokenError("Google authentication token has expired")

        exp = claims.get("exp")
        if exp and exp < int(time.time()):
            raise InvalidGoogleTokenError("Google authentication token has expired")

        expected_aud = settings.FIREBASE_PROJECT_ID or None
        return validate_claims_common(claims, require_fresh=require_fresh, expected_audience=expected_aud)

# Global or injected instance
_verifier_instance: Optional[IdentityVerifier] = None

def get_identity_verifier() -> IdentityVerifier:
    global _verifier_instance
    if _verifier_instance is None:
        if settings.APP_ENV == "testing":
            _verifier_instance = FakeIdentityVerifier()
        elif is_google_auth_available():
            _verifier_instance = FirebaseIdentityVerifier()
        else:
            raise AuthProviderUnavailableError("Google authentication is not configured")
    return _verifier_instance

def set_identity_verifier(verifier: IdentityVerifier):
    global _verifier_instance
    _verifier_instance = verifier
