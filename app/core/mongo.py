"""The connection to MongoDB, and the only door to it: a read-only one.

The API must never write (constitution IV). Repositories are given a ReadOnlyDatabase, which has no
method that writes, instead of pymongo's own database object.
"""

from collections.abc import Iterator, Mapping
from typing import Any

from bson.codec_options import CodecOptions
from bson.raw_bson import RawBSONDocument
from pymongo import MongoClient
from pymongo.collection import Collection
from pymongo.cursor import Cursor
from pymongo.database import Database

from app.core.settings import Settings

Document = dict[str, Any]

# Aggregation stages that write to a collection. ReadOnlyCollection.aggregate refuses them.
WRITING_STAGES = frozenset({"$out", "$merge"})


def create_client(settings: Settings) -> MongoClient:
    """One client for the whole process. It connects in the background, so MongoDB may be down at startup.

    The timeouts are short: a page should get "MongoDB is down" in seconds, not wait pymongo's default 30.
    """
    return MongoClient(
        settings.mongo_uri,
        tz_aware=True,  # dates come back as UTC datetimes, so they are sent out ending in Z
        serverSelectionTimeoutMS=3_000,
        connectTimeoutMS=3_000,
        socketTimeoutMS=20_000,
        appname="starstorm-api",
    )


class ReadOnlyCollection:
    """The read operations of one collection."""

    def __init__(self, collection: Collection) -> None:
        self._collection = collection

    def find_one(
        self,
        query: Mapping[str, Any],
        projection: Mapping[str, Any] | None = None,
        sort: list[tuple[str, int]] | None = None,
    ) -> Document | None:
        return self._collection.find_one(query, projection, sort=sort)

    def find(self, query: Mapping[str, Any], projection: Mapping[str, Any] | None = None) -> Cursor:
        return self._collection.find(query, projection)

    def find_raw(self, query: Mapping[str, Any], projection: Mapping[str, Any]) -> Iterator[bytes]:
        """Like find, but each document as its BSON bytes, for a reader faster than pymongo's own."""
        raw = self._collection.with_options(CodecOptions(document_class=RawBSONDocument))
        return (bytes(document.raw) for document in raw.find(query, projection))

    def count_documents(self, query: Mapping[str, Any]) -> int:
        return self._collection.count_documents(query)

    def estimated_document_count(self) -> int:
        """From the collection's metadata: instant, and exact on a standalone server after a clean write."""
        return self._collection.estimated_document_count()

    def aggregate(self, pipeline: list[Mapping[str, Any]]) -> list[Document]:
        """A read-only aggregation. A stage that writes ($out, $merge) is refused before MongoDB sees it."""
        for stage in pipeline:
            if WRITING_STAGES & set(stage):
                raise ValueError(
                    f"A read-only aggregation can't use {', '.join(WRITING_STAGES & set(stage))}"
                )
        return list(self._collection.aggregate(list(pipeline)))


class ReadOnlyDatabase:
    """One database, seen through ReadOnlyCollection."""

    def __init__(self, database: Database) -> None:
        self._database = database

    def __getitem__(self, name: str) -> ReadOnlyCollection:
        return ReadOnlyCollection(self._database[name])

    def ping(self) -> None:
        """Raises a PyMongoError when MongoDB doesn't answer."""
        self._database.client.admin.command("ping")
