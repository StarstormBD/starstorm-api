from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.search import engine as engine_module
from tests.fakes import FakeDatabase
from tests.test_search_engine import StubEmbedder, lsh_config, repo, vector


@pytest.fixture
def searchable(database: FakeDatabase, monkeypatch: pytest.MonkeyPatch) -> FakeDatabase:
    monkeypatch.setattr(engine_module, "Embedder", StubEmbedder)
    monkeypatch.setattr(engine_module, "has_model", lambda _: True)
    database.collections |= {
        "lsh_config": [lsh_config(bands=1, rows=2)],
        "repos": [
            repo("a/close", vector(1, 1)),
            repo("a/near", vector(1, 0.5), source="readme"),
            repo("a/alone", vector(-1, -1), bands=["0-00"]),
            {"_id": "a/only-stars", "totalStars": 3},
            repo("a/damaged", [1.0]),
        ],
    }
    return database


def error(client: TestClient, path: str) -> tuple[int, str]:
    response = client.get(path)
    return response.status_code, response.json()["error"]["code"]


def test_free_text_search(client: TestClient, searchable: FakeDatabase) -> None:
    body = client.get("/search", params={"q": "  anything  "}).json()
    assert [(r["repo"], r["label"]) for r in body["results"]] == [
        ("a/close", "description only"),
        ("a/near", "README"),
    ]
    assert body["results"][0]["score"] == pytest.approx(1)
    assert body["candidates"] == 3, "the damaged one shares a key too, but can't be compared"


def test_similar_repos_leave_out_the_repo_itself(client: TestClient, searchable: FakeDatabase) -> None:
    body = client.get("/repos/a/close/similar").json()
    assert [r["repo"] for r in body["results"]] == ["a/near"]


def test_nothing_similar_not_found_and_not_searchable_are_three_answers(
    client: TestClient, searchable: FakeDatabase
) -> None:
    alone = client.get("/repos/a/alone/similar")
    assert (alone.status_code, alone.json()) == (200, {"results": [], "candidates": 0})
    assert error(client, "/repos/a/unknown/similar") == (404, "repo_not_found")
    assert error(client, "/repos/a/only-stars/similar") == (409, "repo_not_searchable")
    assert error(client, "/repos/a/damaged/similar") == (409, "repo_not_searchable")


@pytest.mark.parametrize("query", ["", "?q=", "?q=%20%09%0A"])
def test_a_blank_query(client: TestClient, searchable: FakeDatabase, query: str) -> None:
    assert error(client, f"/search{query}") == (422, "query_blank")


def test_a_query_that_is_too_long(client: TestClient, searchable: FakeDatabase) -> None:
    assert client.get("/search", params={"q": "x" * 500}).status_code == 200
    assert error(client, f"/search?q={'x' * 501}") == (422, "invalid_request")


def test_search_is_unavailable_without_lsh_config(client: TestClient, searchable: FakeDatabase) -> None:
    del searchable.collections["lsh_config"]
    assert error(client, "/search?q=x") == (503, "search_unavailable")
    assert error(client, "/repos/a/close/similar") == (503, "search_unavailable")
    assert client.get("/repos/a/close").status_code == 200, "the rest of the app still works"


def test_search_is_unavailable_without_the_model(
    client: TestClient, database: FakeDatabase, tmp_path: Path
) -> None:
    database.collections["lsh_config"] = [lsh_config(bands=1, rows=2)]
    assert error(client, "/search?q=x") == (503, "search_unavailable")


def test_mongodb_down_is_a_different_503(client: TestClient, searchable: FakeDatabase) -> None:
    searchable.down = True
    assert error(client, "/search?q=x") == (503, "service_unavailable")
