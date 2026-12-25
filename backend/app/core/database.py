import os
import secrets
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy import create_engine, event, text
from app.core.config import settings, DEFAULT_APP_SECRET_KEY

Base = declarative_base()

def _enable_sqlite_foreign_keys(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    try:
        cursor.execute("PRAGMA foreign_keys=ON")
    finally:
        cursor.close()

# Handle sqlite test engine vs postgresql
raw_db_url = settings.DATABASE_URL
if raw_db_url.startswith("postgresql://"):
    raw_db_url = raw_db_url.replace("postgresql://", "postgresql+psycopg://", 1)

# Synchronous engine (for Alembic & Celery synchronous tasks if needed)
sync_db_url = raw_db_url
if "+aiosqlite" in sync_db_url:
    sync_db_url = sync_db_url.replace("+aiosqlite", "")
elif "+asyncpg" in sync_db_url:
    sync_db_url = sync_db_url.replace("+asyncpg", "+psycopg")

sync_engine = create_engine(sync_db_url, echo=False, pool_pre_ping=True)
SyncSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=sync_engine)

# Async engine for FastAPI request lifecycle
async_db_url = raw_db_url
if "postgresql+psycopg://" in async_db_url:
    async_db_url = async_db_url.replace("postgresql+psycopg://", "postgresql+psycopg://")
elif async_db_url.startswith("sqlite:///") and "+aiosqlite" not in async_db_url:
    async_db_url = async_db_url.replace("sqlite:///", "sqlite+aiosqlite:///")

async_engine = create_async_engine(async_db_url, echo=False, pool_pre_ping=True)
AsyncSessionLocal = async_sessionmaker(async_engine, expire_on_commit=False, class_=AsyncSession)

if sync_db_url.startswith("sqlite"):
    event.listen(sync_engine, "connect", _enable_sqlite_foreign_keys)
if async_db_url.startswith("sqlite"):
    event.listen(async_engine.sync_engine, "connect", _enable_sqlite_foreign_keys)

async def ensure_signing_secret() -> None:
    """Provision a persisted JWT signing secret when APP_SECRET_KEY is unset.

    Signing tokens with the public development default lets anyone forge
    sessions, so instead we generate a random secret and store it in the
    database. Storing it there keeps sessions valid across restarts and across
    serverless instances that share the database.
    """
    if settings.APP_ENV == "testing":
        return
    if settings.APP_SECRET_KEY and settings.APP_SECRET_KEY != DEFAULT_APP_SECRET_KEY:
        return

    generated = secrets.token_urlsafe(48)
    async with async_engine.begin() as conn:
        await conn.execute(text(
            "CREATE TABLE IF NOT EXISTS app_runtime_config ("
            "key VARCHAR(64) PRIMARY KEY, value TEXT NOT NULL)"
        ))
        await conn.execute(
            text(
                "INSERT INTO app_runtime_config (key, value) "
                "VALUES ('app_secret_key', :value) ON CONFLICT (key) DO NOTHING"
            ),
            {"value": generated},
        )
        result = await conn.execute(
            text("SELECT value FROM app_runtime_config WHERE key = 'app_secret_key'")
        )
        settings.APP_SECRET_KEY = result.scalar_one()


async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()
