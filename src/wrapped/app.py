"""Read-only web/API prototype backed by synthetic sample data."""

import math
import os
import threading
import time
from collections import deque
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import postgres_repository, sample_repository
from .metrics import build_wrapped
from .sample_repository import parse_riot_id


def _data_source() -> str:
    source = os.getenv("WRAPPED_DATA_SOURCE", "sample").strip().lower()
    return source if source in ("sample", "postgres") else "sample"


def _repo():
    return postgres_repository if _data_source() == "postgres" else sample_repository


STATIC_DIR = Path(__file__).with_name("static")
SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; "
        "img-src 'self' data: blob:; "
        "style-src 'self' 'unsafe-inline'; "
        "script-src 'self'; "
        "font-src 'self'; "
        "connect-src 'self'; "
        "frame-ancestors 'none'; "
        "base-uri 'self'; "
        "form-action 'self'"
    ),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}
PRIVATE_PROFILE_RESPONSE = {
    "code": "profile_private_or_not_opted_in",
    "detail": "โปรไฟล์นี้เป็นส่วนตัวหรือยังไม่ได้ยืนยันตัวตนผ่าน Riot Sign On (RSO)",
}


class _SlidingWindowLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by client IP."""

    def __init__(self, max_requests: int = 20, window_seconds: int = 60, max_keys: int = 10_000) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.max_keys = max_keys
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def _prune_expired(self, cutoff: float) -> None:
        expired_keys = [k for k, bucket in self._hits.items() if not bucket or bucket[-1] <= cutoff]
        for k in expired_keys:
            del self._hits[k]
        if len(self._hits) > self.max_keys:
            # Drop oldest-active buckets first to bound memory usage.
            overflow = len(self._hits) - self.max_keys
            oldest = sorted(self._hits.items(), key=lambda item: item[1][-1])[:overflow]
            for k, _ in oldest:
                del self._hits[k]

    def check(self, key: str) -> int | None:
        """Record a request; return Retry-After seconds if rate-limited, else None."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            if len(self._hits) >= min(256, self.max_keys):
                self._prune_expired(cutoff)
            bucket = self._hits.get(key)
            if bucket is not None:
                while bucket and bucket[0] <= cutoff:
                    bucket.popleft()
                if not bucket:
                    del self._hits[key]
                    bucket = None
            if bucket is not None and len(bucket) >= self.max_requests:
                retry_after = max(1, math.ceil(self.window_seconds - (now - bucket[0])))
                return retry_after
            if bucket is None:
                if len(self._hits) >= self.max_keys:
                    oldest_key = min(self._hits, key=lambda k: self._hits[k][-1])
                    del self._hits[oldest_key]
                bucket = deque()
                self._hits[key] = bucket
            bucket.append(now)
            return None

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


lookup_rate_limiter = _SlidingWindowLimiter(max_requests=20, window_seconds=60)


class ProfileLookupRequest(BaseModel):
    riot_id: str = Field(..., min_length=1, max_length=64)


app = FastAPI(
    title="Valorant Wrapped Prototype",
    version="0.1.0",
    description="Sample-data prototype. Riot account linking is not enabled.",
)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    for header, value in SECURITY_HEADERS.items():
        response.headers.setdefault(header, value)
    return response


@app.get("/", include_in_schema=False)
def home() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/riot.txt", include_in_schema=False)
def riot_verification() -> FileResponse:
    return FileResponse(STATIC_DIR / "riot.txt", media_type="text/plain")


@app.get("/api/v1/health")
def health() -> dict[str, str]:
    return {"status": "ok", "mode": f"{_data_source()}-data"}


@app.get("/api/v1/profiles")
def list_profiles() -> dict[str, list[dict]]:
    return {"profiles": _repo().public_profiles()}


@app.post("/api/v1/profiles/lookup")
def lookup_profile(payload: ProfileLookupRequest, request: Request):
    """Lookup an opted-in profile by Riot ID via POST to keep Name#Tag out of URL logs."""
    client_ip = request.client.host if request.client else "unknown"
    retry_after = lookup_rate_limiter.check(client_ip)
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="ค้นหาถี่เกินไป กรุณารอสักครู่แล้วลองใหม่",
            headers={"Retry-After": str(retry_after)},
        )

    if parse_riot_id(payload.riot_id) is None:
        raise HTTPException(
            status_code=422,
            detail="กรุณากรอก Riot ID ในรูปแบบ Name#Tag (เช่น OrbitOne#SEA)",
        )

    profile = _repo().lookup_public_profile_by_riot_id(payload.riot_id)
    if profile is None:
        return JSONResponse(status_code=403, content=PRIVATE_PROFILE_RESPONSE)

    return {"status": "opted_in", "profile": profile}


@app.get("/api/v1/profiles/{slug}")
def get_profile(slug: str) -> dict:
    profile = _repo().public_profile(slug)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    return {key: value for key, value in profile.items() if key != "matches"}


@app.get("/api/v1/profiles/{slug}/wrapped/{year}")
def get_wrapped(slug: str, year: int) -> dict:
    profile = _repo().public_profile(slug)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    if year < 2000 or year > 2100:
        raise HTTPException(status_code=422, detail="Year is outside the supported range")
    return build_wrapped(profile, year)
