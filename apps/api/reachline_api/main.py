from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from reachline_api.api.routes import router
from reachline_api.repositories.memory import DemoRepository
from reachline_api.services.demo_seed import build_demo_seed


def create_app() -> FastAPI:
    app = FastAPI(
        title="Reachline API",
        version="0.1.0",
        description=(
            "Adaptive Coverage Orchestration API. This prototype uses synthetic demo records; "
            "it is not connected to GBfoods systems."
        ),
    )
    cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in cors_origins.split(",") if origin.strip()],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
        allow_headers=["*"],
    )
    repository = DemoRepository()
    repository.reset(build_demo_seed())
    app.state.repository = repository
    app.include_router(router, prefix="/api/v1")
    return app


app = create_app()
