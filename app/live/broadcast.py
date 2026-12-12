"""Hands each live event to every open browser."""

import asyncio
from collections.abc import AsyncIterator
from contextlib import contextmanager
from dataclasses import dataclass


@dataclass(frozen=True)
class LiveEvent:
    name: str  # alert, window or status
    data: str  # JSON


class Broadcaster:
    """One queue per open stream. Everything here runs on the event loop, so it needs no locks."""

    # A browser that is this many events behind isn't reading any more. Its stream is ended; if it is
    # still there, it reconnects and loads the page's data again, so it misses nothing.
    MAX_WAITING = 1_000

    def __init__(self) -> None:
        self._queues: set[asyncio.Queue[LiveEvent | None]] = set()

    @property
    def streams(self) -> int:
        return len(self._queues)

    def publish(self, event: LiveEvent) -> None:
        for queue in list(self._queues):
            try:
                queue.put_nowait(event)
            except asyncio.QueueFull:
                self._queues.discard(queue)
                while not queue.empty():
                    queue.get_nowait()
                queue.put_nowait(None)  # tells events() to stop

    @contextmanager
    def subscribe(self):
        """Use as `with broadcaster.subscribe() as events:`; leaving the block ends the subscription."""
        queue: asyncio.Queue[LiveEvent | None] = asyncio.Queue(self.MAX_WAITING)
        self._queues.add(queue)
        try:
            yield self._events(queue)
        finally:
            self._queues.discard(queue)

    @staticmethod
    async def _events(queue: asyncio.Queue[LiveEvent | None]) -> AsyncIterator[LiveEvent]:
        while (event := await queue.get()) is not None:
            yield event
