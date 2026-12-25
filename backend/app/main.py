import time
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.core.config import settings
from app.core.logging import setup_logging, logger
from app.core.errors import AppError
from app.core.database import async_engine, Base, ensure_signing_secret
from app.core.identity import validate_firebase_config
from app.api.v1.auth import router as auth_router
from app.api.v1.auth_google import router as auth_google_router
from app.api.v1.workspaces import router as workspaces_router
from app.api.v1.datasets import router as datasets_router
from app.api.v1.analytics import router as analytics_router
from app.api.v1.dashboards import router as dashboards_router
from app.api.v1.ml import router as ml_router
from app.api.v1.reports import router as reports_router
from app.api.v1.audit import router as audit_router
from app.api.v1.usage import router as usage_router
from app.api.v1.health import router as health_router

setup_logging()

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing DataPilot AI Backend...")
    # Eagerly validate Firebase settings at startup
    if settings.GOOGLE_AUTH_ENABLED:
        validate_firebase_config()
    if settings.DATABASE_URL.startswith("sqlite"):
        logger.warning(
            "No DATABASE_URL configured; falling back to SQLite at %s. "
            "Data on the serverless filesystem is ephemeral, so configure a "
            "Postgres DATABASE_URL for durable storage.",
            settings.DATABASE_URL,
        )
    async with async_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await ensure_signing_secret()
    logger.info("Database schema initialized.")
    yield
    logger.info("Shutting down DataPilot AI Backend...")
    await async_engine.dispose()

app = FastAPI(
    title="DataPilot AI API",
    version="1.0.0",
    description="Enterprise AI-powered Business Intelligence SaaS API",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Request ID & Timing Middleware
@app.middleware("http")
async def request_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-Id") or str(uuid.uuid4())
    start_time = time.time()
    
    response = await call_next(request)
    
    process_time = int((time.time() - start_time) * 1000)
    response.headers["X-Request-Id"] = request_id
    response.headers["X-Process-Time-Ms"] = str(process_time)
    
    # Security headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    
    return response

# Prometheus-style /metrics endpoint
@app.get("/metrics")
async def metrics():
    return JSONResponse(
        content={
            "app_name": "datapilot-ai",
            "uptime_seconds": time.time(),
            "status": "up"
        }
    )

# Global Exception Handlers
@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError):
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details
            }
        }
    )

@app.exception_handler(Exception)
async def generic_error_handler(request: Request, exc: Exception):
    logger.exception(f"Unhandled server error: {str(exc)}")
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred. Please try again later.",
                "details": {}
            }
        }
    )

# Routers
app.include_router(health_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(auth_google_router, prefix="/api/v1")
app.include_router(workspaces_router, prefix="/api/v1")
app.include_router(datasets_router, prefix="/api/v1")
app.include_router(analytics_router, prefix="/api/v1")
app.include_router(dashboards_router, prefix="/api/v1")
app.include_router(ml_router, prefix="/api/v1")
app.include_router(reports_router, prefix="/api/v1")
app.include_router(audit_router, prefix="/api/v1")
app.include_router(usage_router, prefix="/api/v1")
