"""What search reads: the hyperplanes of `lsh_config`, and the repos that share a band key."""

from app.core.mongo import Document, ReadOnlyDatabase
from app.search.raw_embeddings import read_candidate


class SearchRepository:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._database = database

    def lsh_config(self) -> Document | None:
        return self._database["lsh_config"].find_one({"_id": "lsh"})

    def candidates(self, band_keys: list[str], exclude: str | None) -> list[Document]:
        """Every repo with at least one of the keys, each once, through the index on `lshBands`."""
        query: Document = {"lshBands": {"$in": band_keys}}
        if exclude is not None:
            query["_id"] = {"$ne": exclude}
        found = self._database["repos"].find_raw(query, {"embedding": 1, "textSource": 1})
        return [read_candidate(raw) for raw in found]
