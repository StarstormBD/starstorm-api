"""The StarStorm API: read-only over the MongoDB the Scala pipeline fills.

Run it with:  uv run uvicorn app.main:app --reload
"""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import alerts, batch, dashboard, galaxy, health, network, repos, search, status, stream, windows
from app.core.errors import install_error_handlers
from app.core.logging import RequestLog, configure_logging
from app.core.mongo import ReadOnlyDatabase, create_client
from app.core.settings import Settings, get_settings
from app.live.broadcast import Broadcaster
from app.live.poller import LivePoller
from app.repositories.search import SearchRepository
from app.search.engine import SearchEngine
from app.search.galaxy import GalaxyMap


def create_app(settings: Settings | None = None, database: ReadOnlyDatabase | None = None) -> FastAPI:
    """The whole app. Tests pass their own `database`; otherwise it connects to the one in the settings."""
    settings = settings or get_settings()
    configure_logging()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        client = create_client(settings)
        app.state.settings = settings
        app.state.database = database or ReadOnlyDatabase(client[settings.mongo_database])
        app.state.search_engine = SearchEngine(SearchRepository(app.state.database), settings.model_dir)
        app.state.galaxy = GalaxyMap(app.state.database)
        app.state.galaxy.warm()
        warming_up = asyncio.create_task(asyncio.to_thread(app.state.search_engine.warm_up))
        app.state.broadcaster = Broadcaster()
        poller = LivePoller(app.state.database, app.state.broadcaster, settings.sse_poll_seconds)
        polling = asyncio.create_task(poller.run())
        yield
        await warming_up
        polling.cancel()
        with suppress(asyncio.CancelledError):
            await polling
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

    for module in (health, status, windows, alerts, stream, repos, search, batch, network, galaxy, dashboard):
        app.include_router(module.router)
    return app


app = create_app()
