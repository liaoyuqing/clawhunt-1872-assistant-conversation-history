"""FastAPI application factory."""

from __future__ import annotations

from fastapi import FastAPI

from app.api import audit, conversations


def create_app() -> FastAPI:
    app = FastAPI(
        title="Member Space Assistant History",
        version="1.0.0",
        description="Assistant conversation history: own-scope list, search, rename, hide.",
    )
    app.include_router(conversations.router)
    app.include_router(audit.router)

    @app.get("/healthz", tags=["ops"])
    def healthz() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
