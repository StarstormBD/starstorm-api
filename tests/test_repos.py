from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.fakes import FakeDatabase, utc
from tests.test_alerts import alert

Q1_FIELDS = {
    "firstSeen": utc("2025-03-12T00:00:00Z"),
    "lastSeen": utc("2025-03-12T23:45:00Z"),
    "totalStars": 2002,
    "totalForks": 176,
    "peakAttention": 30,
}
ENRICHED = {
    "enrichStatus": "fetched",
    "enrichedAt": utc("2026-12-12T11:13:11Z"),
    "readme": "# Hello",
    "description": "A framework",
    "topics": ["ai", "python"],
    "embedding": [0.1] * 384,
    "textSource": "readme",
    "lshBands": ["0-10000110"],
}


def repo_window(repo: str, start: str, stars: int, forks: int) -> dict[str, Any]:
    return {
        "_id": f"{repo}|{start}",
        "repo": repo,
        "windowStart": utc(start),
        "eventsByType": {"WatchEvent": stars},
        "stars": stars,
        "forks": forks,
        "attention": stars + 2 * forks,
    }


def test_an_alerted_repo_has_everything(client: TestClient, database: FakeDatabase) -> None:
    database.collections |= {
        "repos": [{"_id": "openai/agents", **Q1_FIELDS, **ENRICHED}],
        "repo_windows": [
            repo_window("openai/agents", "2025-03-12T00:05:00Z", 4, 1),
            repo_window("openai/agents", "2025-03-12T00:00:00Z", 16, 0),
            repo_window("openai/agents-2", "2025-03-12T00:00:00Z", 9, 9),
        ],
        "alerts": [
            alert("openai/agents", "2025-03-12T00:00:00Z"),
            alert("openai/agents", "2025-03-12T08:25:00Z"),
            alert("openai/agents-2", "2025-03-12T09:00:00Z"),
        ],
        "baselines": [
            {"_id": "openai/agents", "meanAttention": 1.45, "stddevAttention": 4.2, "windows": 576}
        ],
    }
    body = client.get("/repos/openai/agents").json()
    assert body["_id"] == "openai/agents"
    assert body["readme"] == "# Hello"
    assert body["searchable"] is True
    assert body["baseline"] == {"meanAttention": 1.45, "stddevAttention": 4.2, "windows": 576}
    assert body["history"] == [
        {"windowStart": "2025-03-12T00:00:00Z", "stars": 16, "forks": 0, "attention": 16},
        {"windowStart": "2025-03-12T00:05:00Z", "stars": 4, "forks": 1, "attention": 6},
    ]
    assert [a["start"] for a in body["alerts"]] == ["2025-03-12T08:25:00Z", "2025-03-12T00:00:00Z"]
    assert not {"embedding", "lshBands"} & set(body)


def test_a_repo_seen_but_never_enriched(client: TestClient, database: FakeDatabase) -> None:
    database.collections["repos"] = [{"_id": "a/b", **Q1_FIELDS}]
    body = client.get("/repos/a/b").json()
    assert body["totalStars"] == 2002
    assert body["searchable"] is False
    assert body["baseline"] is None
    assert (body["history"], body["alerts"]) == ([], [])
    assert not {"enrichStatus", "readme", "description", "topics"} & set(body)


def test_a_new_repo_with_only_its_description(client: TestClient, database: FakeDatabase) -> None:
    database.collections["repos"] = [
        {
            "_id": "a/new",
            "enrichStatus": "pending",
            "description": "My first site",
            "topics": [],
            "embedding": [0.1] * 384,
            "textSource": "description",
        }
    ]
    body = client.get("/repos/a/new").json()
    assert body["description"] == "My first site"
    assert body["searchable"] is True
    assert not {"totalStars", "firstSeen", "readme"} & set(body)


def test_a_repo_gone_from_github(client: TestClient, database: FakeDatabase) -> None:
    database.collections["repos"] = [{"_id": "a/gone", **Q1_FIELDS, "enrichStatus": "not_found"}]
    assert client.get("/repos/a/gone").json()["enrichStatus"] == "not_found"


def test_a_repo_whose_document_is_still_on_its_way(client: TestClient, database: FakeDatabase) -> None:
    database.collections["repo_windows"] = [repo_window("a/b", "2025-03-12T00:00:00Z", 12, 0)]
    body = client.get("/repos/a/b").json()
    assert (body["_id"], len(body["history"])) == ("a/b", 1)


def test_unknown_repo(client: TestClient) -> None:
    response = client.get("/repos/no/such")
    assert (response.status_code, response.json()["error"]["code"]) == (404, "repo_not_found")


def test_special_characters_in_the_name_are_not_a_pattern(client: TestClient, database: FakeDatabase) -> None:
    database.collections["repos"] = [{"_id": "a/b.c"}]
    database.collections["repo_windows"] = [
        repo_window("a/b.c", "2025-03-12T00:00:00Z", 1, 0),
        repo_window("a/bxc", "2025-03-12T00:00:00Z", 1, 0),
    ]
    assert len(client.get("/repos/a/b.c").json()["history"]) == 1


@pytest.mark.parametrize(
    "broken",
    [
        {"embedding": [0.0] * 384},
        {"embedding": [0.1] * 383},
        {"embedding": [0.1] * 383 + [float("nan")]},
        {"embedding": [0.1] * 383 + [float("inf")]},
        {"embedding": [0.1] * 383 + ["0.1"]},
        {"embedding": None},
        {"textSource": None},
    ],
)
def test_a_damaged_embedding_is_not_searchable(
    client: TestClient, database: FakeDatabase, broken: dict[str, Any]
) -> None:
    database.collections["repos"] = [{"_id": "a/b", **ENRICHED, **broken}]
    assert client.get("/repos/a/b").json()["searchable"] is False
