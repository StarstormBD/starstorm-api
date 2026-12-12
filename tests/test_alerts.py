from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.fakes import FakeDatabase, utc


def alert(repo: str, start: str, **fields: Any) -> dict[str, Any]:
    """A closed, explained alert as Q2 and the explainer store it."""
    return {
        "_id": f"{repo}|{start}",
        "repo": repo,
        "status": "closed",
        "start": utc(start),
        "end": utc("2025-03-12T18:00:00Z"),
        "durationMinutes": 5,
        "latestScore": 16,
        "peakScore": 20,
        "baseline": 1.45,
        "rule": "baseline",
        "suspicious": False,
        "starFarmShare": 0.0,
        "updatedAt": utc("2025-03-12T18:15:00Z"),
        "category": "dev_tool",
        "reason": "A build tool.",
        "explainedAt": utc("2026-12-12T11:13:52Z"),
    } | fields


def unexplained(repo: str, start: str, **fields: Any) -> dict[str, Any]:
    document = alert(repo, start, **fields)
    for field in ("category", "reason", "explainedAt"):
        del document[field]
    return document


@pytest.fixture
def feed(database: FakeDatabase) -> FakeDatabase:
    database.collections["alerts"] = [
        alert("a/old", "2025-03-12T01:00:00Z"),
        alert("b/active-old", "2025-03-12T02:00:00Z", status="active", end=None, category="ai_agent"),
        unexplained("c/newest", "2025-03-12T09:00:00Z", suspicious=True, starFarmShare=0.8),
        alert("z/tie", "2025-03-12T05:00:00Z", category="security"),
        alert("d/tie", "2025-03-12T05:00:00Z", baseline=None),
        unexplained("e/active-new", "2025-03-12T08:00:00Z", status="active", end=None, suspicious=True),
    ]
    return database


def repos(client: TestClient, **params: Any) -> list[str]:
    return [item["repo"] for item in client.get("/alerts", params=params).json()["items"]]


def test_active_first_then_newest_then_by_id(client: TestClient, feed: FakeDatabase) -> None:
    assert repos(client) == ["e/active-new", "b/active-old", "c/newest", "d/tie", "z/tie", "a/old"]


@pytest.mark.parametrize(
    ("params", "expected"),
    [
        ({"status": "active"}, ["e/active-new", "b/active-old"]),
        ({"suspicious": "true"}, ["e/active-new", "c/newest"]),
        ({"category": "security"}, ["z/tie"]),
        ({"category": "unexplained"}, ["e/active-new", "c/newest"]),
        ({"category": "unexplained", "status": "closed", "suspicious": "true"}, ["c/newest"]),
        ({"category": "other"}, []),
    ],
)
def test_filters(client: TestClient, feed: FakeDatabase, params: dict[str, str], expected: list[str]) -> None:
    assert repos(client, **params) == expected
    assert client.get("/alerts", params=params).json()["total"] == len(expected)


def test_total_counts_all_pages(client: TestClient, feed: FakeDatabase) -> None:
    assert repos(client, limit=2, offset=2) == ["c/newest", "d/tie"]
    assert client.get("/alerts", params={"limit": 2, "offset": 2}).json()["total"] == 6
    assert repos(client, offset=100) == []


def test_fields_without_a_value_are_absent(client: TestClient, feed: FakeDatabase) -> None:
    items = {item["repo"]: item for item in client.get("/alerts").json()["items"]}
    assert not {"category", "reason", "explainedAt", "end"} & set(items["e/active-new"])
    assert "baseline" not in items["d/tie"]
    assert items["a/old"] == {
        "_id": "a/old|2025-03-12T01:00:00Z",
        "repo": "a/old",
        "status": "closed",
        "start": "2025-03-12T01:00:00Z",
        "end": "2025-03-12T18:00:00Z",
        "durationMinutes": 5,
        "latestScore": 16,
        "peakScore": 20,
        "baseline": 1.45,
        "rule": "baseline",
        "suspicious": False,
        "starFarmShare": 0.0,
        "updatedAt": "2025-03-12T18:15:00Z",
        "category": "dev_tool",
        "reason": "A build tool.",
        "explainedAt": "2026-12-12T11:13:52Z",
    }


@pytest.mark.parametrize(
    "params", [{"status": "open"}, {"category": "games"}, {"limit": 501}, {"offset": -1}]
)
def test_bad_filters_are_rejected(client: TestClient, params: dict[str, Any]) -> None:
    response = client.get("/alerts", params=params)
    assert (response.status_code, response.json()["error"]["code"]) == (422, "invalid_request")


def test_an_alert_with_hardly_any_fields_does_not_break_the_feed(
    client: TestClient, database: FakeDatabase
) -> None:
    damaged = {"_id": "a/b|2025-03-12T01:00:00Z", "status": "closed", "start": utc("2025-03-12T01:00:00Z")}
    database.collections["alerts"] = [damaged]
    assert client.get("/alerts").json()["items"] == [
        {
            "_id": "a/b|2025-03-12T01:00:00Z",
            "repo": "a/b",
            "start": "2025-03-12T01:00:00Z",
            "status": "closed",
        }
    ]


def test_no_alerts_yet(client: TestClient) -> None:
    assert client.get("/alerts").json() == {"items": [], "total": 0}
