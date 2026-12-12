"""Watches MongoDB for changes and broadcasts them (ERD R9).

The compose MongoDB is a standalone server, which has no change streams, so one task per API process
reads the few small documents that matter every SSE_POLL_SECONDS and compares them with the last time.
"""

import asyncio
import logging
from dataclasses import dataclass

from pymongo.errors import PyMongoError

from app.core.mongo import Document, ReadOnlyDatabase
from app.live.broadcast import Broadcaster, LiveEvent
from app.repositories.alerts import AlertsRepository
from app.repositories.status import StatusRepository
from app.repositories.windows import WindowsRepository
from app.schemas.alerts import Alert
from app.schemas.live import WindowChange
from app.services.status import describe_status

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class View:
    """What the poller saw in MongoDB at one moment."""

    alerts: dict[str, Document]
    window: str | None  # the newest window with its top 10
    users: str | None  # the newest window with its distinct users; written separately (see windows.py)
    status: Document | None


def read_view(database: ReadOnlyDatabase) -> View:
    windows = WindowsRepository(database)
    latest = windows.latest_with_top10()
    return View(
        alerts={alert["_id"]: alert for alert in AlertsRepository(database).all()},
        window=latest["_id"] if latest else None,
        users=windows.newest_start_with_users(),
        status=StatusRepository(database).get(),
    )


def changes(old: View, new: View) -> list[LiveEvent]:
    """The events that tell a browser showing `old` about `new`."""
    events = []

    # A new alert, Q2's updates and its close, and the explainer's later answer are all a changed document.
    for alert_id, alert in new.alerts.items():
        if alert != old.alerts.get(alert_id):
            data = Alert.from_document(alert).model_dump_json(by_alias=True, exclude_unset=True)
            events.append(LiveEvent("alert", data))

    # Usually the distinct users are in before the top 10. If they come after it, say so again.
    late_users = new.users != old.users and new.users == new.window
    if new.window is not None and (new.window != old.window or late_users):
        events.append(LiveEvent("window", WindowChange(window=new.window).model_dump_json()))

    if new.status != old.status:
        data = describe_status(new.status).model_dump_json(exclude_unset=True)
        events.append(LiveEvent("status", data))
    return events


class LivePoller:
    def __init__(self, database: ReadOnlyDatabase, broadcaster: Broadcaster, seconds: float) -> None:
        self._database = database
        self._broadcaster = broadcaster
        self._seconds = seconds
        self._view: View | None = None
        self._failing = False

    async def run(self) -> None:
        """Polls until cancelled. A failure never ends it: the next round tries again."""
        while True:
            await self.poll()
            await asyncio.sleep(self._seconds)

    async def poll(self) -> None:
        try:
            view = await asyncio.to_thread(read_view, self._database)  # pymongo blocks, so not on the loop
            events = changes(self._view, view) if self._view else []  # the first look only sets the view
        except Exception as error:
            if not self._failing:  # once per outage, not every 2 seconds
                expected = isinstance(error, PyMongoError)
                reason = str(error).split(" (configured")[0]
                log.warning("Live updates paused, retrying: %s", reason, exc_info=None if expected else error)
            self._failing = True
            return

        if self._failing:
            log.info("Live updates are back")
            self._failing = False
        # Changes made during an outage are still differences from the last view, so they are sent now.
        self._view = view
        for event in events:
            self._broadcaster.publish(event)
        if events:
            log.info("Sent %d live events to %d streams", len(events), self._broadcaster.streams)
