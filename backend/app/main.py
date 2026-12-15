from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db.database import Base, engine
from app.db import models  # noqa: F401 - register all ORM tables before create_all
from app.routes.auth import router as auth_router
from app.routes.projects import router as projects_router
from app.routes.pipeline import router as pipeline_router


def _allowed_origins() -> list[str]:
    configured = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,capacitor://localhost,http://localhost")
    origins = [origin.strip() for origin in configured.split(",") if origin.strip()]
    for native_origin in ("https://localhost", "capacitor://localhost"):
        if native_origin not in origins:
            origins.append(native_origin)
    return origins


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Ghost Canvas Reconstruction API",
    version="0.1.0",
    description="JWT-protected project, photo-upload, and classical multi-view reconstruction service.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(auth_router, prefix="/api")
app.include_router(projects_router, prefix="/api")
app.include_router(pipeline_router, prefix="/api")


@app.get("/health", tags=["system"])
@app.get("/api/health", tags=["system"])
def health() -> dict[str, str]:
    return {"status": "ok", "service": "ghost-canvas-api"}
