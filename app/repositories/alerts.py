"""The `alerts` collection: one document per spike episode, `_id` = "owner/name|<start>"."""

from collections.abc import Mapping
from typing import Any

from pymongo import ASCENDING, DESCENDING

from app.core.mongo import Document, ReadOnlyDatabase
from app.repositories.prefixes import of_repo

# "active" comes before "closed" in the alphabet, so sorting by status puts active alerts on top.
ACTIVE_THEN_NEWEST = [("status", ASCENDING), ("start", DESCENDING), ("_id", ASCENDING)]


class AlertsRepository:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._collection = database["alerts"]

    def page(self, query: Mapping[str, Any], limit: int, offset: int) -> list[Document]:
        return list(self._collection.find(query).sort(ACTIVE_THEN_NEWEST).skip(offset).limit(limit))

    def of_repo(self, repo: str) -> list[Document]:
        """One repo's alerts, newest first."""
        return list(self._collection.find(of_repo(repo)).sort("_id", DESCENDING))

    def all(self) -> list[Document]:
        """Every alert, for the live poller. The collection holds a few hundred small documents per day."""
        return list(self._collection.find({}))

    def count(self, query: Mapping[str, Any]) -> int:
        return self._collection.count_documents(query)
