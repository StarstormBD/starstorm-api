from datetime import timedelta
from typing import Any

from fastapi.testclient import TestClient

from app.core.times import to_id
from tests.fakes import FakeDatabase, utc


def window(start: str, repos: int = 10, **fields: Any) -> dict[str, Any]:
    top = [{"repo": f"owner/repo-{i}", "attention": 50 - i} for i in range(repos)]
    return {
        "_id": start,
        "windowStart": utc(start),
        "windowEnd": utc(start) + timedelta(minutes=5),
        "totalEvents": 13051,
        "eventsByType": {"WatchEvent": 631},
        "distinctUsersApprox": 6932,
        "distinctUsersExact": 6910,
        "top10Approx": top,
        "top10Exact": top,
    } | fields


def test_top_is_the_latest_window(client: TestClient, database: FakeDatabase) -> None:
    database.collections["windows"] = [window("2025-03-12T15:05:00Z"), window("2025-03-12T15:00:00Z")]
    body = client.get("/top").json()["window"]
    assert body["windowStart"] == "2025-03-12T15:05:00Z"
    assert body["windowEnd"] == "2025-03-12T15:10:00Z"
    assert body["top10Approx"][0] == {"repo": "owner/repo-0", "attention": 50}
    assert body["distinctUsersApprox"] == 6932
    assert body["noActivity"] is False
    assert "eventsByType" not in body


def test_a_window_with_only_its_distinct_users_is_not_finished(
    client: TestClient, database: FakeDatabase
) -> None:
    half_written = window("2025-03-12T15:05:00Z")
    del half_written["top10Approx"], half_written["top10Exact"], half_written["totalEvents"]
    database.collections["windows"] = [window("2025-03-12T15:00:00Z"), half_written]
    assert client.get("/top").json()["window"]["windowStart"] == "2025-03-12T15:00:00Z"
    asked_for = client.get("/top", params={"window": "2025-03-12T15:05:00Z"}).json()["window"]
    assert asked_for["noActivity"] is False
    assert "top10Approx" not in asked_for


def test_quiet_window_is_shown_as_no_activity(client: TestClient, database: FakeDatabase) -> None:
    database.collections["windows"] = [
        window("2025-03-12T15:00:00Z"),
        window("2025-03-12T15:05:00Z", repos=0),
    ]
    response = client.get("/top")
    assert response.status_code == 200
    assert response.json()["window"]["windowStart"] == "2025-03-12T15:05:00Z"
    assert response.json()["window"]["noActivity"] is True


def test_fewer_than_10_repos_gives_only_those(client: TestClient, database: FakeDatabase) -> None:
    database.collections["windows"] = [window("2025-03-12T15:05:00Z", repos=3)]
    assert len(client.get("/top").json()["window"]["top10Approx"]) == 3


def test_before_the_first_window(client: TestClient) -> None:
    response = client.get("/top")
    assert (response.status_code, response.json()) == (200, {"window": None})
    assert client.get("/windows").json() == {"items": []}


def test_one_window_by_its_start(client: TestClient, database: FakeDatabase) -> None:
    database.collections["windows"] = [window("2025-03-12T15:00:00Z"), window("2025-03-12T15:05:00Z")]
    for same_moment in ("2025-03-12T15:00:00Z", "2025-03-12T15:00:00", "2025-03-12T17:00:00+02:00"):
        body = client.get("/top", params={"window": same_moment}).json()
        assert body["window"]["windowStart"] == "2025-03-12T15:00:00Z", same_moment


def test_unknown_and_malformed_windows(client: TestClient, database: FakeDatabase) -> None:
    database.collections["windows"] = [window("2025-03-12T15:00:00Z")]
    unknown = client.get("/top", params={"window": "2025-03-13T00:00:00Z"})
    assert (unknown.status_code, unknown.json()["error"]["code"]) == (404, "window_not_found")
    malformed = client.get("/top", params={"window": "yesterday"})
    assert (malformed.status_code, malformed.json()["error"]["code"]) == (422, "invalid_request")


def test_series_is_the_newest_windows_oldest_first(client: TestClient, database: FakeDatabase) -> None:
    start = utc("2025-03-12T00:00:00Z")
    database.collections["windows"] = [window(to_id(start + timedelta(minutes=5 * i))) for i in range(6)]

    def starts(**params: Any) -> list[str]:
        return [item["windowStart"][11:16] for item in client.get("/windows", params=params).json()["items"]]

    assert starts() == ["00:00", "00:05", "00:10", "00:15", "00:20", "00:25"]
    assert starts(limit=2) == ["00:20", "00:25"]
    assert starts(**{"from": "2025-03-12T00:10:00Z", "to": "2025-03-12T00:20:00Z"}) == ["00:10", "00:15"]
    assert client.get("/windows", params={"limit": 0}).status_code == 422
    assert set(client.get("/windows").json()["items"][0]) == {
        "windowStart", "distinctUsersApprox", "distinctUsersExact", "totalEvents"
    }  # fmt: skip
