"""The `alerts` collection: one document per spike episode, `_id` = "owner/name|<start>"."""

from collections.abc import Mapping
from typing import Any

from pymongo import ASCENDING, DESCENDING

from app.core.mongo import Document, ReadOnlyDatabase

# "active" comes before "closed" in the alphabet, so sorting by status puts active alerts on top.
ACTIVE_THEN_NEWEST = [("status", ASCENDING), ("start", DESCENDING), ("_id", ASCENDING)]


class AlertsRepository:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._collection = database["alerts"]

    def page(self, query: Mapping[str, Any], limit: int, offset: int) -> list[Document]:
        return list(self._collection.find(query).sort(ACTIVE_THEN_NEWEST).skip(offset).limit(limit))

    def count(self, query: Mapping[str, Any]) -> int:
        return self._collection.count_documents(query)
