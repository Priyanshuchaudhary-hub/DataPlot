import os
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from app.core.database import get_db
from app.core.config import settings

router = APIRouter(prefix="/health", tags=["health"])

@router.get("/live")
async def liveness():
    return {"status": "ok", "service": "datapilot-ai"}

@router.get("/ready")
async def readiness(db: AsyncSession = Depends(get_db)):
    checks = {}
    
    # 1. Database Check
    try:
        await db.execute(text("SELECT 1"))
        checks["database"] = "healthy"
    except Exception as e:
        checks["database"] = f"unhealthy: {str(e)}"

    # 2. Storage Check
    try:
        if settings.OBJECT_STORAGE_BACKEND == "local":
            os.makedirs(settings.LOCAL_STORAGE_PATH, exist_ok=True)
            checks["storage"] = "healthy"
        else:
            checks["storage"] = "configured"
    except Exception as e:
        checks["storage"] = f"unhealthy: {str(e)}"

    # 3. Redis Check (informative)
    checks["redis"] = "configured"

    is_ready = all(v in ("healthy", "configured") for v in checks.values())
    status_code = status.HTTP_200_OK if is_ready else status.HTTP_503_SERVICE_UNAVAILABLE

    return JSONResponse(
        status_code=status_code,
        content={"status": "ready" if is_ready else "not_ready", "checks": checks}
    )
