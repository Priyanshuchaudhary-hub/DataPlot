import os
import time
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
    In production, raises RuntimeError if invalid or if emulator is used.
    In dev/test, returns False if invalid and logs warning.
    """
    if not settings.GOOGLE_AUTH_ENABLED:
        return False

    is_prod = settings.APP_ENV == "production"

    if is_prod and settings.FIREBASE_AUTH_EMULATOR_HOST:
        raise RuntimeError("FIREBASE_AUTH_EMULATOR_HOST is strictly forbidden in production")

    if not settings.FIREBASE_PROJECT_ID and not settings.FIREBASE_AUTH_EMULATOR_HOST:
        if is_prod:
            raise RuntimeError("FIREBASE_PROJECT_ID is required in production when GOOGLE_AUTH_ENABLED=true")
        logger.warning("FIREBASE_PROJECT_ID is missing; Google auth is disabled in development")
        return False

    if settings.FIREBASE_SERVICE_ACCOUNT_JSON_B64:
        try:
            raw = base64.b64decode(settings.FIREBASE_SERVICE_ACCOUNT_JSON_B64).decode("utf-8")
            cred = json.loads(raw)
            sa_proj = cred.get("project_id")
            if sa_proj and settings.FIREBASE_PROJECT_ID and sa_proj != settings.FIREBASE_PROJECT_ID:
                msg = f"Firebase service account project_id ({sa_proj}) != FIREBASE_PROJECT_ID ({settings.FIREBASE_PROJECT_ID})"
                if is_prod:
                    raise RuntimeError(msg)
                logger.warning(msg)
                return False
        except Exception as e:
            if is_prod:
                raise RuntimeError(f"Invalid FIREBASE_SERVICE_ACCOUNT_JSON_B64: {e}")
            logger.warning(f"Invalid FIREBASE_SERVICE_ACCOUNT_JSON_B64: {e}")
            return False

    return True

def is_google_auth_available() -> bool:
    try:
        return bool(settings.GOOGLE_AUTH_ENABLED and validate_firebase_config())
    except Exception:
        return False

class FirebaseIdentityVerifier(IdentityVerifier):
    def __init__(self):
        self._initialized = False

    def _ensure_initialized(self):
        if self._initialized:
            return

        import firebase_admin
        from firebase_admin import credentials

        # If emulator host is configured, expose to environment
        if settings.FIREBASE_AUTH_EMULATOR_HOST:
            os.environ["FIREBASE_AUTH_EMULATOR_HOST"] = settings.FIREBASE_AUTH_EMULATOR_HOST
            logger.info(f"Using Firebase Auth Emulator at {settings.FIREBASE_AUTH_EMULATOR_HOST}")

        if not firebase_admin._apps:
            cred = None
            if settings.FIREBASE_SERVICE_ACCOUNT_JSON_B64:
                try:
                    raw_json = base64.b64decode(settings.FIREBASE_SERVICE_ACCOUNT_JSON_B64).decode("utf-8")
                    cred_dict = json.loads(raw_json)
                    cred = credentials.Certificate(cred_dict)
                except Exception as e:
                    logger.error(f"Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON_B64: {e}")
                    raise RuntimeError(f"Invalid FIREBASE_SERVICE_ACCOUNT_JSON_B64 configuration: {e}")
            elif settings.GOOGLE_APPLICATION_CREDENTIALS and os.path.exists(settings.GOOGLE_APPLICATION_CREDENTIALS):
                cred = credentials.Certificate(settings.GOOGLE_APPLICATION_CREDENTIALS)

            options = {}
            if settings.FIREBASE_PROJECT_ID:
                options["projectId"] = settings.FIREBASE_PROJECT_ID

            if cred:
                firebase_admin.initialize_app(cred, options=options)
            else:
                firebase_admin.initialize_app(options=options)

        self._initialized = True

    async def verify_token(self, id_token: str, require_fresh: bool = False) -> VerifiedClaims:
        self._ensure_initialized()
        from firebase_admin import auth as fb_auth

        decoded_claims = None
        has_service_account = bool(
            settings.FIREBASE_SERVICE_ACCOUNT_JSON_B64 or
            settings.GOOGLE_APPLICATION_CREDENTIALS or
            settings.FIREBASE_AUTH_EMULATOR_HOST
        )

        # 1. Attempt admin verification with check_revoked=True if service account or emulator available
        if has_service_account:
            try:
                decoded_claims = fb_auth.verify_id_token(id_token, check_revoked=True)
            except fb_auth.RevokedIdTokenError:
                raise InvalidGoogleTokenError("Google authentication token has been revoked")
            except fb_auth.ExpiredIdTokenError:
                raise InvalidGoogleTokenError("Google authentication token has expired")
            except Exception as e:
                err_str = str(e).lower()
                if any(x in err_str for x in ["certificate", "connection", "timeout", "network", "failed to fetch"]):
                    raise AuthProviderUnavailableError("Google authentication service is unreachable. Please try again.")
                logger.warning(f"Admin revocation check failed ({type(e).__name__}), falling back to public cert verification")

        # 2. Public cert fallback or standard verification
        if decoded_claims is None:
            try:
                decoded_claims = fb_auth.verify_id_token(id_token, check_revoked=False)
            except fb_auth.RevokedIdTokenError:
                raise InvalidGoogleTokenError("Google authentication token has been revoked")
            except fb_auth.ExpiredIdTokenError:
                raise InvalidGoogleTokenError("Google authentication token has expired")
            except Exception as e:
                err_str = str(e).lower()
                if any(x in err_str for x in ["certificate", "connection", "timeout", "network", "failed to fetch"]):
                    raise AuthProviderUnavailableError("Google authentication service is unreachable. Please try again.")
                logger.warning(f"Firebase token verification failed: {type(e).__name__}")
                raise InvalidGoogleTokenError("Failed to verify Google authentication token")

        return validate_claims_common(
            decoded_claims,
            require_fresh=require_fresh,
            expected_audience=settings.FIREBASE_PROJECT_ID or None
        )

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
        elif settings.FIREBASE_PROJECT_ID:
            _verifier_instance = FirebaseIdentityVerifier()
        else:
            _verifier_instance = FakeIdentityVerifier()
    return _verifier_instance

def set_identity_verifier(verifier: IdentityVerifier):
    global _verifier_instance
    _verifier_instance = verifier
