"""The `windows` collection: one document per 5-minute window, `_id` = its start.

Two Spark queries write each document, one the distinct users and one the top 10s and totals. For a few
seconds a new window can have only one of the two.
"""

from pymongo import DESCENDING

from app.core.mongo import Document, ReadOnlyDatabase

TOP_FIELDS = {
    "windowStart": 1,
    "windowEnd": 1,
    "top10Approx": 1,
    "top10Exact": 1,
    "distinctUsersApprox": 1,
    "distinctUsersExact": 1,
    "totalEvents": 1,
}
SERIES_FIELDS = {"windowStart": 1, "distinctUsersApprox": 1, "distinctUsersExact": 1, "totalEvents": 1}


class WindowsRepository:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._collection = database["windows"]

    def latest_with_top10(self) -> Document | None:
        """The newest window whose top 10 is in. One with only its distinct users isn't finished yet."""
        return self._collection.find_one(
            {"top10Approx": {"$exists": True}}, TOP_FIELDS, sort=[("_id", DESCENDING)]
        )

    def newest_start_with_users(self) -> str | None:
        """The `_id` of the newest window whose distinct users are in."""
        document = self._collection.find_one(
            {"distinctUsersApprox": {"$exists": True}}, {"_id": 1}, sort=[("_id", DESCENDING)]
        )
        return document["_id"] if document else None

    def get(self, window_id: str) -> Document | None:
        return self._collection.find_one({"_id": window_id}, TOP_FIELDS)

    def newest(self, from_id: str | None, to_id: str | None, limit: int) -> list[Document]:
        """The newest `limit` windows starting in [from_id, to_id), oldest first."""
        bounds = {operator: bound for operator, bound in (("$gte", from_id), ("$lt", to_id)) if bound}
        query = {"_id": bounds} if bounds else {}
        newest_first = self._collection.find(query, SERIES_FIELDS).sort("_id", DESCENDING).limit(limit)
        return list(newest_first)[::-1]
