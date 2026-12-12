from collections.abc import AsyncIterator

from fastapi import APIRouter, Request
from fastapi.sse import EventSourceResponse, ServerSentEvent

router = APIRouter(tags=["alerts"])


@router.get("/stream/alerts", response_class=EventSourceResponse)
async def stream_alerts(request: Request) -> AsyncIterator[ServerSentEvent]:
    """Live updates as Server-Sent Events, for the browser's `EventSource`.

    - `alert`: the full alert after any change, shaped as in `/alerts`. Replace the row with the same `_id`.
    - `window`: `{"window": "<start>"}`, a new window is finished. Load `/top` and `/windows` again.
    - `status`: the badge, shaped as `/status`.

    Only changes are sent, so load the page's data after every (re)connect. A `: ping` comment every 15
    seconds keeps the connection open.
    """
    with request.app.state.broadcaster.subscribe() as events:
        # Sent at once, so the browser knows it is subscribed, with how soon to reconnect (milliseconds).
        yield ServerSentEvent(comment="connected", retry=2_000)
        async for event in events:
            yield ServerSentEvent(event=event.name, raw_data=event.data)
