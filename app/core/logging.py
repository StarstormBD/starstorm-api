"""Logs go to stdout: one line per request with its path, status and time."""

import logging
import sys
import time

from starlette.types import ASGIApp, Message, Receive, Scope, Send

log = logging.getLogger("starstorm.request")


def configure_logging() -> None:
    logging.basicConfig(
        level=logging.INFO,
        stream=sys.stdout,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        force=True,
    )


class RequestLog:
    """Logs each request once its response is complete. A live stream is logged when the browser leaves.

    Plain ASGI rather than Starlette's BaseHTTPMiddleware, which gets in the way of streaming responses.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        started = time.perf_counter()
        status = 500

        async def remember_status(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, remember_status)
        finally:
            elapsed_ms = (time.perf_counter() - started) * 1000
            query = f"?{scope['query_string'].decode()}" if scope["query_string"] else ""
            log.info("%s %s%s -> %d in %.0f ms", scope["method"], scope["path"], query, status, elapsed_ms)
