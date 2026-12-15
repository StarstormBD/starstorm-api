import pytest
from starlette.websockets import WebSocketDisconnect

from app.live.broadcast import LiveEvent


def test_playback_only_finished_oldest_first(client, database):
    database.collections["windows"] = [
        {"_id": "b", "windowStart": "b", "totalEvents": 50},
        {"_id": "a", "windowStart": "a", "totalEvents": 10},
        {"_id": "c", "windowStart": "c"},
    ]
    assert [r["windowStart"] for r in client.get("/playback").json()] == ["a", "b"]


def test_projected_page(client, database):
    database.collections["repos"] = [
        {"_id": str(i), "embedding": [1, 2], "readme": "long"} for i in range(12)
    ]
    rows = client.get("/collections/repos?page=2").json()
    assert len(rows) == 2
    assert all(set(row) == {"_id"} for row in rows)
    assert client.get("/collections/other").status_code == 404


def test_push_and_cleanup(client):
    bus = client.app.state.broadcaster
    with client.websocket_connect("/ws") as socket:
        assert socket.receive_json() == {"type": "ready"}
        client.portal.call(bus.publish, LiveEvent("window", '{"window":"now"}'))
        assert socket.receive_json() == {"type": "window", "data": {"window": "now"}}
    assert bus.streams == 0


def test_origin(client):
    with (
        pytest.raises(WebSocketDisconnect),
        client.websocket_connect("/ws", headers={"origin": "https://example.org"}),
    ):
        pass
