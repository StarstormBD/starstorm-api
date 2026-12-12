from fastapi.testclient import TestClient

from tests.fakes import FakeDatabase, utc

REPLAY = {
    "_id": "producer",
    "source": "replay",
    "speed": 10,
    "githubTime": utc("2025-03-12T15:05:30Z"),
    "lastFile": "2025-03-12-14",
    "delayed": False,
    "updatedAt": utc("2026-12-12T15:59:08Z"),
}
LIVE = {
    "_id": "producer",
    "source": "live",
    "githubTime": utc("2026-12-09T18:59:58Z"),
    "lastFile": "2026-12-09-18",
    "nextFileExpectedAt": utc("2026-12-09T20:05:00Z"),
    "delayed": False,
    "updatedAt": utc("2026-12-09T19:41:00Z"),
}


def test_replay_badge(client: TestClient, database: FakeDatabase) -> None:
    database.collections["status"] = [REPLAY]
    assert client.get("/status").json() == {
        "available": True,
        "label": "Replay · 10x · GitHub time 15:05 UTC",
        "source": "replay",
        "speed": 10,
        "githubTime": "2025-03-12T15:05:30Z",
        "lastFile": "2025-03-12-14",
        "delayed": False,
        "updatedAt": "2026-12-12T15:59:08Z",
    }


def test_live_badge_has_the_last_update_and_the_next_file(client: TestClient, database: FakeDatabase) -> None:
    database.collections["status"] = [LIVE]
    body = client.get("/status").json()
    assert body["label"] == "Live, about 1 h behind"
    assert body["githubTime"] == "2026-12-09T18:59:58Z"
    assert body["nextFileExpectedAt"] == "2026-12-09T20:05:00Z"
    assert "speed" not in body


def test_delayed_is_passed_on_as_the_producer_wrote_it(client: TestClient, database: FakeDatabase) -> None:
    database.collections["status"] = [{**LIVE, "delayed": True}]
    assert client.get("/status").json()["delayed"] is True


def test_replay_that_has_sent_nothing_yet(client: TestClient, database: FakeDatabase) -> None:
    database.collections["status"] = [{"_id": "producer", "source": "replay", "speed": 10}]
    assert client.get("/status").json()["label"] == "Replay · 10x"


def test_pipeline_not_started(client: TestClient) -> None:
    response = client.get("/status")
    assert response.status_code == 200
    assert response.json() == {"available": False}


def test_a_field_stored_as_null_is_left_out(client: TestClient, database: FakeDatabase) -> None:
    database.collections["status"] = [{**LIVE, "speed": None}]
    assert "speed" not in client.get("/status").json()
