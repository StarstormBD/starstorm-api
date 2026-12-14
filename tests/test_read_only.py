"""The API must never write to MongoDB (constitution IV). This scans all the code for anything that could."""

import ast
from pathlib import Path

import pytest

from app.core.mongo import ReadOnlyCollection, ReadOnlyDatabase

ROOT = Path(__file__).parent.parent

WRITES = {
    "insert_one", "insert_many", "update_one", "update_many", "replace_one", "delete_one", "delete_many",
    "find_one_and_update", "find_one_and_replace", "find_one_and_delete", "bulk_write",
    "create_index", "create_indexes", "drop_index", "drop_indexes", "drop", "drop_collection",
    "drop_database", "create_collection", "rename",
}  # fmt: skip


def calls_in(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    return {
        n.func.attr for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)
    }


@pytest.mark.parametrize("folder", ["app", "scripts"])
def test_no_file_calls_a_write_operation(folder: str) -> None:
    for path in (ROOT / folder).rglob("*.py"):
        assert not calls_in(path) & WRITES, f"{path} writes to MongoDB"


def test_only_the_ping_runs_a_database_command() -> None:
    users = [p for p in (ROOT / "app").rglob("*.py") if "command" in calls_in(p)]
    assert users == [ROOT / "app" / "core" / "mongo.py"]
    assert users[0].read_text(encoding="utf-8").count(".command(") == 1


def test_repositories_are_given_read_operations_only() -> None:
    public = {name for name in dir(ReadOnlyCollection) if not name.startswith("_")}
    assert public == {
        "find",
        "find_one",
        "find_raw",
        "count_documents",
        "estimated_document_count",
        "aggregate",
    }
    assert {name for name in dir(ReadOnlyDatabase) if not name.startswith("_")} == {"ping"}


@pytest.mark.parametrize("stage", ["$out", "$merge"])
def test_an_aggregation_that_writes_is_refused(stage: str) -> None:
    class NeverCalled:
        def aggregate(self, _pipeline):  # pragma: no cover - must not be reached
            raise AssertionError("the pipeline reached MongoDB")

    collection = ReadOnlyCollection(NeverCalled())  # type: ignore[arg-type]
    with pytest.raises(ValueError, match="read-only"):
        collection.aggregate([{"$match": {}}, {stage: "somewhere"}])
