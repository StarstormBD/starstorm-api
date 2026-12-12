"""The `status` collection: one document, written by the producer."""

from app.core.mongo import Document, ReadOnlyDatabase


class StatusRepository:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._collection = database["status"]

    def get(self) -> Document | None:
        return self._collection.find_one({"_id": "producer"})
