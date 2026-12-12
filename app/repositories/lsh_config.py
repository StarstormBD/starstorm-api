"""The `lsh_config` collection: one document with the band-key hyperplanes, written by the enricher."""

from app.core.mongo import ReadOnlyDatabase


class LshConfigRepository:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._collection = database["lsh_config"]

    def exists(self) -> bool:
        return self._collection.find_one({"_id": "lsh"}, {"_id": 1}) is not None
