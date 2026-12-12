import asyncio
import json
from typing import Any

from app.live.broadcast import Broadcaster, LiveEvent
from app.live.poller import LivePoller
from tests.fakes import FakeDatabase, utc
from tests.test_alerts import alert, unexplained
from tests.test_status import REPLAY
from tests.test_windows import window


class Browser:
    """An open stream, and a poller that looks when told to."""

    def __init__(self, database: FakeDatabase, broadcaster: Broadcaster, events: Any) -> None:
        self._poller = LivePoller(database, broadcaster, seconds=3600)
        self._events = events

    async def poll(self) -> None:
        await self._poller.poll()

    async def received(self) -> list[tuple[str, dict[str, Any]]]:
        """What arrived since the last time."""
        received = []
        while True:
            try:
                event = await asyncio.wait_for(anext(self._events), timeout=0.05)
            except TimeoutError:
                return received
            received.append((event.name, json.loads(event.data)))


def watch(database: FakeDatabase, scenario: Any) -> None:
    async def run() -> None:
        broadcaster = Broadcaster()
        queue: asyncio.Queue[LiveEvent] = asyncio.Queue()
        broadcaster.publish = queue.put_nowait  # type: ignore[method-assign]

        class Events:
            async def __anext__(self) -> LiveEvent:
                return await queue.get()

        await scenario(Browser(database, broadcaster, Events()))

    asyncio.run(run())


def test_an_alert_from_opening_to_the_llm_answer() -> None:
    database = FakeDatabase(alerts=[alert("old/repo", "2025-03-12T01:00:00Z")])
    opened = unexplained("a/b", "2025-03-12T15:05:00Z", status="active", end=None, latestScore=12)

    async def scenario(browser: Browser) -> None:
        await browser.poll()
        assert await browser.received() == [], "the alerts that were there at the start are not news"

        steps = [
            opened,
            opened | {"latestScore": 30, "peakScore": 30},
            opened | {"latestScore": 30, "status": "closed", "end": utc("2025-03-12T15:15:00Z")},
            opened | {"status": "closed", "category": "dev_tool", "reason": "A\nbuild tool."},
        ]
        for step in steps:
            database.collections["alerts"] = [alert("old/repo", "2025-03-12T01:00:00Z"), step]
            await browser.poll()
            [(name, data)] = await browser.received()
            assert (name, data["_id"]) == ("alert", "a/b|2025-03-12T15:05:00Z")
            assert data["latestScore"] == step["latestScore"]
            assert data["status"] == step["status"]
            assert data.get("reason") == step.get("reason")
        await browser.poll()
        assert await browser.received() == [], "nothing changed, nothing sent"

    watch(database, scenario)


def test_a_window_is_announced_once_its_top10_is_in() -> None:
    database = FakeDatabase(windows=[window("2025-03-12T15:00:00Z")])
    finished = window("2025-03-12T15:05:00Z")
    users_only = {k: v for k, v in finished.items() if k not in ("top10Approx", "top10Exact")}
    top10_only = {k: v for k, v in finished.items() if not k.startswith("distinctUsers")}
    announced = [("window", {"window": "2025-03-12T15:05:00Z"})]

    async def scenario(browser: Browser) -> None:
        await browser.poll()
        database.collections["windows"].append(users_only)
        await browser.poll()
        assert await browser.received() == []
        database.collections["windows"][-1] = finished
        await browser.poll()
        assert await browser.received() == announced

    async def other_order(browser: Browser) -> None:
        database.collections["windows"] = [window("2025-03-12T15:00:00Z")]
        await browser.poll()
        database.collections["windows"].append(top10_only)
        await browser.poll()
        assert await browser.received() == announced
        database.collections["windows"][-1] = finished
        await browser.poll()
        assert await browser.received() == announced, "again, now with its distinct users"

    watch(database, scenario)
    watch(database, other_order)


def test_the_badge_is_sent_when_the_status_changes() -> None:
    database = FakeDatabase()

    async def scenario(browser: Browser) -> None:
        await browser.poll()
        database.collections["status"] = [REPLAY]
        await browser.poll()
        [(name, data)] = await browser.received()
        assert (name, data["label"]) == ("status", "Replay · 10x · GitHub time 15:05 UTC")

    watch(database, scenario)


def test_changes_made_while_mongodb_was_away_are_sent_after_it() -> None:
    database = FakeDatabase()

    async def scenario(browser: Browser) -> None:
        await browser.poll()
        database.down = True
        await browser.poll()
        database.collections["alerts"] = [alert("a/b", "2025-03-12T15:05:00Z")]
        database.down = False
        await browser.poll()
        assert [name for name, _ in await browser.received()] == ["alert"]

    watch(database, scenario)


def test_every_stream_gets_every_event_and_a_stuck_one_is_ended() -> None:
    async def run() -> None:
        broadcaster = Broadcaster()
        broadcaster.MAX_WAITING = 2
        with broadcaster.subscribe() as reading, broadcaster.subscribe() as stuck:
            for number in range(3):
                broadcaster.publish(LiveEvent("window", str(number)))
                assert (await anext(reading)).data == str(number)
            assert [event async for event in stuck] == []
            assert broadcaster.streams == 1
        assert broadcaster.streams == 0

    asyncio.run(run())
