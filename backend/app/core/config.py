import os
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    APP_ENV: str = "development"
    APP_SECRET_KEY: str = "dev-insecure-secret-key-change-in-production-min-32-chars"
    ACCESS_TOKEN_MINUTES: int = 15
    REFRESH_TOKEN_DAYS: int = 7
    
    # Databases
    DATABASE_URL: str = "postgresql+psycopg://datapilot:datapilot@localhost:5432/datapilot"
    REDIS_URL: str = "redis://localhost:6379/0"
    
    # Object Storage
    OBJECT_STORAGE_BACKEND: str = "local" # "minio" or "local"
    OBJECT_STORAGE_ENDPOINT: str = "http://localhost:9000"
    OBJECT_STORAGE_BUCKET: str = "datapilot-files"
    OBJECT_STORAGE_ACCESS_KEY: str = "minioadmin"
    OBJECT_STORAGE_SECRET_KEY: str = "minioadminpassword"
    LOCAL_STORAGE_PATH: str = "./storage"
    
    # LLM
    LLM_PROVIDER: str = "mock" # "gemini" or "mock"
    LLM_API_KEY: str = ""
    LLM_MODEL: str = "gemini-1.5-flash"

    # Firebase & Google Auth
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
