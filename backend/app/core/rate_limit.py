import time
from typing import Dict, Tuple
from fastapi import Request
from app.core.errors import AppError

# In-memory token bucket rate limiter with fallback if Redis is unavailable
_memory_rate_limit: Dict[str, Tuple[int, float]] = {}

class RateLimitExceeded(AppError):
    def __init__(self, message: str = "Rate limit exceeded. Please try again shortly."):
        super().__init__(code="RATE_LIMIT_EXCEEDED", message=message, status_code=429)

def rate_limit(key_prefix: str, max_requests: int = 60, window_seconds: int = 60):
    async def _rate_limit_dep(request: Request):
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            client_ip = forwarded.split(",")[0].strip()
        else:
            client_ip = request.client.host if request.client else "unknown"
        now = time.time()
        bucket_key = f"{key_prefix}:{client_ip}"

        count, reset_at = _memory_rate_limit.get(bucket_key, (0, now + window_seconds))
        if now > reset_at:
            _memory_rate_limit[bucket_key] = (1, now + window_seconds)
            return

        if count >= max_requests:
            raise RateLimitExceeded()

        _memory_rate_limit[bucket_key] = (count + 1, reset_at)

    return _rate_limit_dep
