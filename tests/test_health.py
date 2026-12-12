from pathlib import Path

from fastapi.testclient import TestClient

from tests.fakes import FakeDatabase


def test_empty_database_is_healthy_but_cannot_search(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "mongo": True,
        "status": False,
        "lshConfig": False,
        "model": False,
        "search": False,
    }


def test_search_needs_both_the_model_and_lsh_config(
    client: TestClient, database: FakeDatabase, tmp_path: Path
) -> None:
    (tmp_path / "model.onnx").touch()
    (tmp_path / "tokenizer.json").touch()
    assert client.get("/health").json()["search"] is False
    database.collections["lsh_config"] = [{"_id": "lsh"}]
    assert client.get("/health").json()["search"] is True


def test_mongo_down_is_a_503_in_the_error_shape(client: TestClient, database: FakeDatabase) -> None:
    database.down = True
    response = client.get("/health")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "service_unavailable"


def test_unknown_path_and_method_use_the_error_shape(client: TestClient) -> None:
    assert client.get("/nope").json() == {"error": {"code": "not_found", "message": "Not Found"}}
    assert client.post("/health").json()["error"]["code"] == "method_not_allowed"


def test_only_the_web_app_may_call_from_a_browser(client: TestClient) -> None:
    allowed = client.get("/health", headers={"Origin": "http://localhost:5173"})
    assert allowed.headers["access-control-allow-origin"] == "http://localhost:5173"
    other = client.get("/health", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in other.headers


def test_every_endpoint_is_a_get(client: TestClient) -> None:
    for path, operations in client.get("/openapi.json").json()["paths"].items():
        assert set(operations) == {"get"}, path
