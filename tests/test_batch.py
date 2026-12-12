from datetime import timedelta
from typing import Any

from fastapi.testclient import TestClient

from tests.fakes import FakeDatabase, utc


def insight(query: str, day: str, rows: list[dict[str, Any]]) -> dict[str, Any]:
    start = utc(f"{day}T00:00:00Z")
    return {
        "_id": f"{query}|{day}T00:00:00Z|",
        "query": query,
        "from": start,
        "to": start + timedelta(days=1),
        "computedAt": utc("2026-12-12T17:16:00Z"),
        "rows": rows,
    }


LEAD = {
    "repo": "camel-ai/camel",
    "firstTrendingAt": utc("2025-03-11T04:08:40Z"),
    "alreadyTrending": True,
    "peakAttention": 12,
    "alertId": None,
    "alertStart": None,
    "hoursEarlier": None,
}


def test_a_replay_day_and_a_live_day(client: TestClient, database: FakeDatabase) -> None:
    peak = {"hour": 23, "eventType": "PushEvent", "events": 900, "windows": 9}
    database.collections["insights"] = [
        insight("peak_hours", "2025-03-12", [peak]),
        insight("top_categories", "2025-03-12", [{"category": "unexplained", "alerts": 129}]),
        insight("trend_duration", "2025-03-12", []),
        insight("trending_lead", "2025-03-12", [LEAD]),
        insight("peak_hours", "2026-12-09", []),
    ]
    assert client.get("/insights/days").json() == {"items": ["2026-12-09", "2025-03-12"]}

    newest = client.get("/insights").json()
    assert newest["day"] == "2026-12-09"
    assert newest["peak_hours"]["rows"] == []
    assert newest["trending_lead"] is None

    replay = client.get("/insights", params={"day": "2025-03-12"}).json()
    assert replay["peak_hours"] == {"computedAt": "2026-12-12T17:16:00Z", "rows": [peak]}
    assert replay["top_categories"]["rows"] == [{"category": "unexplained", "alerts": 129}]
    assert replay["trending_lead"]["rows"] == [
        {
            "repo": "camel-ai/camel",
            "firstTrendingAt": "2025-03-11T04:08:40Z",
            "alreadyTrending": True,
            "peakAttention": 12,
        }
    ]


def test_no_insights_yet(client: TestClient) -> None:
    nothing = dict.fromkeys(("peak_hours", "trend_duration", "top_categories", "trending_lead"))
    assert client.get("/insights/days").json() == {"items": []}
    assert client.get("/insights").json() == {"day": None, **nothing}
    assert client.get("/insights", params={"day": "2025-03-12"}).json() == {"day": "2025-03-12", **nothing}
    assert client.get("/insights", params={"day": "12 March"}).status_code == 422


def run(structure: str, setting: str, memory: int, dataset: str = "2025-03-12") -> dict[str, Any]:
    return {
        "_id": f"{structure}|{dataset}|{setting}",
        "structure": structure,
        "params": {"rsd": 0.02},
        "metric": "relative_error",
        "error": 0.0116,
        "extraMetrics": {"p95": 0.0289},
        "approx": {"memoryBytes": memory, "timeMs": 546},
        "exact": {"memoryBytes": 795712, "timeMs": 1232},
        "dataset": dataset,
        "runAt": utc("2026-12-12T17:20:00Z"),
    }


def test_runs_are_grouped_by_structure_smallest_first(client: TestClient, database: FakeDatabase) -> None:
    database.collections["eval_runs"] = [
        run("hll", "rsd=0.01", 13112),
        run("bloom", "fpp=0.01", 60016),
        run("hll", "rsd=0.05", 416),
        run("hll", "rsd=0.01", 13112, dataset="2025-03-11"),
    ]
    items = client.get("/eval").json()["items"]
    assert [(i["structure"], len(i["runs"])) for i in items] == [
        ("hll", 3), ("cms_top10", 0), ("cms_star_farm", 0), ("bloom", 1), ("lsh", 0)
    ]  # fmt: skip
    assert [r["approx"]["memoryBytes"] for r in items[0]["runs"]] == [416, 13112, 13112]
    assert items[0]["runs"][0]["extraMetrics"] == {"p95": 0.0289}

    [only] = client.get("/eval", params={"structure": "hll", "dataset": "2025-03-12"}).json()["items"]
    assert (only["structure"], len(only["runs"])) == ("hll", 2)
    assert client.get("/eval", params={"structure": "trie"}).status_code == 422
