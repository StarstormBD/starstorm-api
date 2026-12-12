"""Stand-ins for MongoDB, so the tests need no server and nothing here ever writes to one."""

import re
from collections.abc import Iterator
from datetime import datetime
from typing import Any

import bson
from pymongo.errors import ServerSelectionTimeoutError


def matches(document: dict[str, Any], query: dict[str, Any]) -> bool:
    """The few query operators the repositories use."""
    for field, wanted in query.items():
        missing = field not in document
        value = document.get(field)
        conditions = wanted if isinstance(wanted, dict) else {"$eq": wanted}
        for operator, operand in conditions.items():
            values = value if isinstance(value, list) else [value]
            ok = {
                "$eq": lambda v=value, o=operand: v == o,
                "$ne": lambda v=value, o=operand: v != o,
                "$gte": lambda v=value, o=operand, m=missing: not m and v >= o,
                "$lte": lambda v=value, o=operand, m=missing: not m and v <= o,
                "$lt": lambda v=value, o=operand, m=missing: not m and v < o,
                "$in": lambda vs=values, o=operand: any(v in o for v in vs),
                "$exists": lambda o=operand, m=missing: m != o,
                "$regex": lambda v=value, o=operand: isinstance(v, str) and re.search(o, v) is not None,
            }[operator]
            if not ok():
                return False
    return True


def project(document: dict[str, Any], projection: dict[str, Any] | None) -> dict[str, Any]:
    if not projection:
        return dict(document)
    wanted = {field for field, shown in projection.items() if shown}
    if wanted - {"_id"} or wanted == {"_id"}:
        return {k: v for k, v in document.items() if k in wanted or (k == "_id" and projection.get("_id", 1))}
    return {k: v for k, v in document.items() if k not in projection}


class FakeCursor:
    def __init__(self, documents: list[dict[str, Any]]) -> None:
        self._documents = documents

    def sort(self, keys: Any, direction: int = 1) -> "FakeCursor":
        for field, way in reversed(keys if isinstance(keys, list) else [(keys, direction)]):
            self._documents.sort(key=lambda d, f=field: d.get(f), reverse=way == -1)
        return self

    def skip(self, count: int) -> "FakeCursor":
        self._documents = self._documents[count:]
        return self

    def limit(self, count: int) -> "FakeCursor":
        self._documents = self._documents[:count] if count else self._documents
        return self

    def __iter__(self) -> Iterator[dict[str, Any]]:
        return iter(self._documents)


class FakeCollection:
    def __init__(self, documents: list[dict[str, Any]]) -> None:
        self.documents = documents

    def find(self, query: dict[str, Any], projection: dict[str, Any] | None = None) -> FakeCursor:
        return FakeCursor([project(d, projection) for d in self.documents if matches(d, query)])

    def find_raw(self, query: dict[str, Any], projection: dict[str, Any]) -> Iterator[bytes]:
        return (bson.encode(document) for document in self.find(query, projection))

    def find_one(
        self, query: dict[str, Any], projection: dict[str, Any] | None = None, sort: Any = None
    ) -> dict[str, Any] | None:
        cursor = FakeCursor([d for d in self.documents if matches(d, query)])
        found = list(cursor.sort(sort) if sort else cursor)
        return project(found[0], projection) if found else None

    def count_documents(self, query: dict[str, Any]) -> int:
        return sum(matches(d, query) for d in self.documents)


class FakeDatabase:
    """Has the same methods as app.core.mongo.ReadOnlyDatabase. Set `down` to act like a stopped MongoDB."""

    def __init__(self, **collections: list[dict[str, Any]]) -> None:
        self.collections = collections
        self.down = False

    def _check(self) -> None:
        if self.down:
            raise ServerSelectionTimeoutError("localhost:27017: connection refused, Timeout: 3.0s")

    def __getitem__(self, name: str) -> FakeCollection:
        self._check()
        return FakeCollection(self.collections.setdefault(name, []))

    def ping(self) -> None:
        self._check()


def utc(text: str) -> datetime:
    return datetime.fromisoformat(text.replace("Z", "+00:00"))
