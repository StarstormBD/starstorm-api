"""Dashboard history, projected database samples and socket updates."""

import asyncio
import json
from contextlib import suppress
from typing import Annotated

from bson import json_util
from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect

from app.api.dependencies import DatabaseDep

router = APIRouter(tags=["dashboard"])
COLLECTIONS = (
    "repos",
    "repo_windows",
    "baselines",
    "windows",
    "alerts",
    "insights",
    "eval_runs",
    "status",
    "lsh_config",
)


@router.get("/collections")
def collections(database: DatabaseDep):
    return {name: database[name].estimated_document_count() for name in COLLECTIONS}


@router.get("/collections/{name}")
def documents(name: str, database: DatabaseDep, page: Annotated[int, Query(ge=1, le=100000)] = 1):
    """Bounded, read-only pages. Omit bulky text and model arrays."""
    if name not in COLLECTIONS:
        raise HTTPException(404, "Unknown collection")
    omit = dict.fromkeys(("readme", "embedding", "lshBands", "planes", "hyperplanes"), 0)
    rows = database[name].find({}, omit).sort("_id", 1).skip((page - 1) * 10).limit(10)
    return json.loads(json_util.dumps(list(rows)))


@router.get("/playback")
def playback(database: DatabaseDep):
    """The most recent day of finalized 5-minute windows, oldest first."""
    fields = {"_id": 0, "windowStart": 1, "totalEvents": 1, "top10Exact": 1, "eventsByType": 1}
    rows = database["windows"].find({"totalEvents": {"$exists": True}}, fields)
    return list(rows.sort("windowStart", -1).limit(288))[::-1]


@router.websocket("/ws")
async def socket(ws: WebSocket):
    """Use the same snapshot diffs as SSE. Clients refresh after every connection."""
    origin = ws.headers.get("origin")
    if origin and origin not in ws.app.state.settings.cors_origins:
        await ws.close(code=1008)
        return
    await ws.accept()
    with ws.app.state.broadcaster.subscribe() as events:

        async def send():
            await ws.send_json({"type": "ready"})
            async for event in events:
                await ws.send_json({"type": event.name, "data": json.loads(event.data)})
            await ws.close(code=1013)

        async def listen():
            while True:
                await ws.receive_text()

        tasks = [asyncio.create_task(send()), asyncio.create_task(listen())]
        try:
            await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        finally:
            for task in tasks:
                task.cancel()
            for task in tasks:
                with suppress(asyncio.CancelledError, WebSocketDisconnect):
                    await task


@router.get("/trace")
def trace(database: DatabaseDep, hour: str = "", index: Annotated[int, Query(ge=0, le=99)] = 0):
    """Sample bounded records from the producer's archive, without consuming Kafka."""
    import gzip
    import os
    import re
    from datetime import datetime
    from pathlib import Path

    root = Path(os.getenv("ARCHIVE_DIR", Path(__file__).resolve().parents[3] / "starstorm-pipeline" / "data"))
    hours = sorted(
        (p.name[:-8] for p in root.glob("*.json.gz")
         if re.fullmatch(r"\d{4}-\d\d-\d\d-(?:\d|1\d|2[0-3])\.json\.gz", p.name)),
        key=lambda h: (h[:10], int(h[11:])), reverse=True
    )
    if not hours:
        raise HTTPException(404, "No GH Archive files found. Check ARCHIVE_DIR.")
    if not hour:
        status = database["status"].find_one({"_id": "producer"}) or {}
        hour = status.get("lastFile")
        if hour not in hours:
            hour = hours[0]
    if hour not in hours:
        raise HTTPException(404, "Unknown archive hour")
    records = []
    try:
        with gzip.open(root / (hour + ".json.gz")) as stream:
            for _ in range(100):
                line = stream.readline(512 * 1024)
                if not line or not line.endswith(b"\n"):
                    break
                records.append(json.loads(line))
    except (OSError, EOFError, ValueError) as exc:
        raise HTTPException(503, "Archive unavailable or incomplete") from exc
    if index >= len(records):
        raise HTTPException(404, "No sample at this position")
    raw = records[index]
    repo = raw["repo"]["name"]
    value = dict(id=raw["id"], eventType=raw["type"], repo=repo,
                 actor=raw["actor"]["login"], createdAt=raw["created_at"])
    if raw["type"] == "CreateEvent":
        for key, dest in (("ref_type", "refType"), ("description", "description")):
            if raw["payload"].get(key) is not None:
                value[dest] = raw["payload"][key]
    t = datetime.fromisoformat(raw["created_at"].replace("Z", "+00:00"))
    start = t.replace(minute=t.minute // 5 * 5, second=0).strftime("%Y-%m-%dT%H:%M:%SZ")
    def lookup(name, uid, fields):
        return database[name].find_one({"_id": uid}, {k: 1 for k in fields.split()})

    docs = {
        "windows": lookup("windows", start, "totalEvents eventsByType"),
        "repo_windows": lookup("repo_windows", repo + "|" + start, "stars forks attention"),
        "baselines": lookup("baselines", repo, "meanAttention"),
        "repos": lookup("repos", repo, "description enrichStatus totalStars totalForks"),
        "alerts": lookup("alerts", repo + "|" + start, "start end peakScore status reason"),
    }
    return dict(hours=hours, hour=hour, raw=raw, value=value, start=start,
                docs=json.loads(json_util.dumps(docs)),
                samples=[dict(type=r["type"], repo=r["repo"]["name"], time=r["created_at"])
                         for r in records])

