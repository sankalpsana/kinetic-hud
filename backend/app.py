"""FastAPI + Modal ASGI application entry point."""

import os
import sys
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import modal

# Ensure backend/ package root is on sys.path both locally and inside Modal (/root/backend)
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import GEMINI_MODEL, has_gemini_key  # noqa: E402
from routers import admin, equipment, profile, routine, sessions  # noqa: E402

web_app = FastAPI(
    title="Kinetic HUD Adaptive Hypertrophy API",
    description="Personalized Gemini Coach, Match-or-Create visual translator, and hypertrophy telemetry engine",
    version="5.0.0",
)

web_app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@web_app.get("/api/health")
def health():
    return {
        "status": "online",
        "system": "Kinetic HUD Cockpit API",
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
    secrets_list.append(
        modal.Secret.from_local_environ(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY"])
    )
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
