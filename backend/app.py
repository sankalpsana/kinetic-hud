"""FastAPI + Modal ASGI application entry point."""

import os
import sys
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
import modal

# Ensure backend/ package root is on sys.path both locally and inside Modal (/root/backend)
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import GEMINI_MODEL, has_gemini_key, reset_request_gemini_key  # noqa: E402
from routers import admin, equipment, profile, routine, sessions  # noqa: E402

web_app = FastAPI(
    title="LyftAI Adaptive Hypertrophy API",
    description="Personalized Gemini Coach, Match-or-Create visual translator, and hypertrophy telemetry engine",
    version="5.0.0",
)

_allowed_origins_env = os.environ.get("ALLOWED_ORIGINS", "").strip()
_allowed_origins = (
    [o.strip() for o in _allowed_origins_env.split(",") if o.strip() and o.strip() != "*"]
    if _allowed_origins_env
    else ["http://localhost:3000", "http://127.0.0.1:3000"]
)
_allowed_origin_regex = None if _allowed_origins_env else r"^https://[a-z0-9-]+\.vercel\.app$"

web_app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_origin_regex=_allowed_origin_regex,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "X-Proxy-Secret"],
    max_age=86400,
)


@web_app.middleware("http")
async def security_and_gemini_key_middleware(request: Request, call_next):
    expected_proxy_secret = os.environ.get("MODAL_PROXY_SECRET", "").strip()
    if expected_proxy_secret and request.url.path != "/api/health" and request.method != "OPTIONS":
        supplied = request.headers.get("x-proxy-secret", "")
        if supplied != expected_proxy_secret:
            from fastapi.responses import JSONResponse
            return JSONResponse(status_code=403, content={"detail": "Forbidden"})
    reset_request_gemini_key()
    try:
        return await call_next(request)
    finally:
        reset_request_gemini_key()


@web_app.get("/api/health")
def health():
    return {
        "status": "online",
        "system": "LyftAI API",
        "version": "5.0.0",
        "gemini_model": GEMINI_MODEL,
        "supabase_configured": bool(os.environ.get("SUPABASE_URL") and os.environ.get("SUPABASE_SERVICE_ROLE_KEY")),
        "gemini_active": has_gemini_key(),
    }


web_app.include_router(profile.router)
web_app.include_router(routine.router)
web_app.include_router(equipment.router)
web_app.include_router(sessions.router)
web_app.include_router(admin.router)

# -----------------
# Modal Deployment Config
# -----------------
modal_image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "fastapi>=0.115.0",
        "uvicorn>=0.30.0",
        "pydantic>=2.8.0",
        "google-genai>=0.1.0",
        "supabase>=2.7.0",
        "python-dotenv>=1.0.0",
        "pillow>=10.0.0",
        "httpx>=0.27.0",
        "cryptography>=43.0.0",
        "PyJWT[crypto]>=2.8.0",
        "python-multipart>=0.0.9",
    )
    .env({"PYTHONPATH": "/root/backend"})
    .add_local_dir(
        local_path=str(BACKEND_DIR),
        remote_path="/root/backend",
        ignore=["__pycache__", "*.pyc", ".env"],
    )
)

app = modal.App("kinetic-hud-api")

secrets_list = []
if os.environ.get("MODAL_SECRET_NAME"):
    secrets_list.append(modal.Secret.from_name(os.environ["MODAL_SECRET_NAME"]))
elif os.environ.get("SUPABASE_SERVICE_ROLE_KEY") and os.environ.get("GEMINI_API_KEY"):
    local_env_keys = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY"]
    if os.environ.get("KEY_ENCRYPTION_SECRET"):
        local_env_keys.append("KEY_ENCRYPTION_SECRET")
    if os.environ.get("SUPABASE_JWT_SECRET"):
        local_env_keys.append("SUPABASE_JWT_SECRET")
    secrets_list.append(modal.Secret.from_local_environ(local_env_keys))
else:
    secrets_list.append(modal.Secret.from_name("kinetic-hud-secrets"))


@app.function(
    image=modal_image,
    secrets=secrets_list,
    min_containers=int(os.environ.get("MODAL_MIN_CONTAINERS", "0")),
)
@modal.asgi_app()
def fastapi_app():
    return web_app


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:web_app", host="0.0.0.0", port=8000, reload=True)
