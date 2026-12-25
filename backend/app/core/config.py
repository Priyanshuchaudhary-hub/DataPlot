import os
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field

DEFAULT_APP_SECRET_KEY = "dev-insecure-secret-key-change-in-production-min-32-chars"


def running_on_vercel() -> bool:
    return bool(os.environ.get("VERCEL"))


def _default_database_url() -> str:
    # Vercel functions only have a writable /tmp directory.
    if running_on_vercel():
        return "sqlite+aiosqlite:////tmp/datapilot.db"
    return "sqlite+aiosqlite:///./datapilot.db"


def _default_local_storage_path() -> str:
    if running_on_vercel():
        return "/tmp/datapilot-storage"
    return "./storage"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    APP_ENV: str = "development"
    APP_SECRET_KEY: str = DEFAULT_APP_SECRET_KEY
    ACCESS_TOKEN_MINUTES: int = 15
    REFRESH_TOKEN_DAYS: int = 7
    
    # Databases
    DATABASE_URL: str = Field(default_factory=_default_database_url)
    REDIS_URL: str = "redis://localhost:6379/0"
    
    # Object Storage
    OBJECT_STORAGE_BACKEND: str = "local" # "minio" or "local"
    OBJECT_STORAGE_ENDPOINT: str = "http://localhost:9000"
    OBJECT_STORAGE_BUCKET: str = "datapilot-files"
    OBJECT_STORAGE_ACCESS_KEY: str = "minioadmin"
    OBJECT_STORAGE_SECRET_KEY: str = "minioadminpassword"
    LOCAL_STORAGE_PATH: str = Field(default_factory=_default_local_storage_path)
    
    # LLM
    LLM_PROVIDER: str = "mock" # "gemini" or "mock"
    LLM_API_KEY: str = ""
    LLM_MODEL: str = "gemini-1.5-flash"

    # Firebase & Google Auth (availability additionally requires FIREBASE_PROJECT_ID)
    GOOGLE_AUTH_ENABLED: bool = True
    FIREBASE_PROJECT_ID: str = ""
    FIREBASE_SERVICE_ACCOUNT_JSON_B64: str = ""
    GOOGLE_APPLICATION_CREDENTIALS: str = ""
    GOOGLE_ALLOWED_EMAIL_DOMAINS: str = ""
    FIREBASE_AUTH_EMULATOR_HOST: str = ""
    
    # Limits & Constraints
    MAX_UPLOAD_MB: int = 25
    MAX_ROWS: int = 1_000_000
    MAX_COLUMNS: int = 500
    SQL_TIMEOUT_SECONDS: int = 10
    SQL_MAX_ROWS: int = 1000
    
    # CORS
    CORS_ORIGINS: str = "http://localhost:3000"
    
    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

settings = Settings()
