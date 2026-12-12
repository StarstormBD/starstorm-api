"""The StarStorm API: read-only over the MongoDB the Scala pipeline fills.

Run it with:  uv run uvicorn app.main:app --reload
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import alerts, health, status, windows
from app.core.errors import install_error_handlers
from app.core.logging import RequestLog, configure_logging
from app.core.mongo import ReadOnlyDatabase, create_client
from app.core.settings import Settings, get_settings


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        client = create_client(settings)
        app.state.settings = settings
        app.state.database = ReadOnlyDatabase(client[settings.mongo_database])
        yield
        client.close()

    app = FastAPI(
        title="StarStorm API",
        description="Which GitHub repositories are gaining attention right now, and is that attention real? "
        "Read-only: every endpoint is a GET, and nothing here can change the pipeline.",
        version="0.1.0",
        lifespan=lifespan,
    )
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["GET"])
    app.add_middleware(RequestLog)
    install_error_handlers(app)

    for module in (health, status, windows, alerts):
        app.include_router(module.router)
    return app


app = create_app()
