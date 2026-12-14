"""Whole-collection reads for the Network page, the day's leaderboard and the repo lookup.

Every read here is a find, a count or a read-only aggregation. Results that scan a whole collection are
cached for a few seconds (app/core/cache.py), so a room full of open pages doesn't multiply the scans.
"""

import re

from pymongo import DESCENDING

from app.core.mongo import Document, ReadOnlyDatabase

TIMELINE_FIELDS = {
    "windowEnd": 1,
    "totalEvents": 1,
    "eventsByType": 1,
    "distinctUsersApprox": 1,
    "distinctUsersExact": 1,
    "top10Approx": 1,
    "top10Exact": 1,
}

LEADER_FIELDS = {
    "totalStars": 1,
    "totalForks": 1,
    "peakAttention": 1,
    "firstSeen": 1,
    "lastSeen": 1,
    "description": 1,
    "enrichStatus": 1,
}


class NetworkRepository:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._database = database
        self.cache_key = id(database)  # one cache entry per database, not per request

    def windows(self, limit: int) -> list[Document]:
        """The newest `limit` windows, oldest first, with their event mix and both top 10s."""
        newest_first = (
            self._database["windows"].find({}, TIMELINE_FIELDS).sort("_id", DESCENDING).limit(limit)
        )
        return list(newest_first)[::-1]

    def estimated(self, collection: str) -> int:
        return self._database[collection].estimated_document_count()

    def repo_counts(self) -> Document:
        """One pass over `repos`: how many there are, seen by Q1, embedded, and per enrich status."""
        found = self._database["repos"].aggregate(
            [
                {
                    "$project": {
                        "tracked": {"$cond": [{"$eq": [{"$type": "$totalStars"}, "missing"]}, 0, 1]},
                        "embedded": {"$cond": [{"$eq": [{"$type": "$lshBands"}, "missing"]}, 0, 1]},
                        "status": {"$ifNull": ["$enrichStatus", "none"]},
                    }
                },
                {
                    "$group": {
                        "_id": "$status",
                        "repos": {"$sum": 1},
                        "tracked": {"$sum": "$tracked"},
                        "embedded": {"$sum": "$embedded"},
                    }
                },
            ]
        )
        return {row["_id"]: row for row in found}

    def alert_counts(self) -> Document:
        rows = self._database["alerts"].aggregate(
            [
                {
                    "$group": {
                        "_id": None,
                        "total": {"$sum": 1},
                        "active": {"$sum": {"$cond": [{"$eq": ["$status", "active"]}, 1, 0]}},
                        "suspicious": {"$sum": {"$cond": [{"$eq": ["$suspicious", True]}, 1, 0]}},
                        "explained": {"$sum": {"$cond": [{"$eq": [{"$type": "$reason"}, "string"]}, 1, 0]}},
                    }
                }
            ]
        )
        return rows[0] if rows else {}

    def leaders(self, limit: int) -> list[Document]:
        """The repos with the most attention over everything replayed so far: stars + 2 × forks."""
        return self._database["repos"].aggregate(
            [
                {"$match": {"totalStars": {"$exists": True}}},
                {"$project": LEADER_FIELDS},
                {
                    "$addFields": {
                        "attention": {
                            "$add": [
                                {"$ifNull": ["$totalStars", 0]},
                                {"$multiply": [2, {"$ifNull": ["$totalForks", 0]}]},
                            ]
                        }
                    }
                },
                {"$sort": {"attention": -1, "_id": 1}},
                {"$limit": limit},
            ]
        )

    def alerts_of(self, repos: list[str]) -> list[Document]:
        return list(
            self._database["alerts"].find(
                {"repo": {"$in": repos}},
                {"repo": 1, "status": 1, "suspicious": 1, "category": 1, "peakScore": 1, "start": 1},
            )
        )

    def history_of(self, repos: list[str]) -> list[Document]:
        """Their `repo_windows`, through the `_id` index: one anchored prefix per repo."""
        prefixes = [re.compile(f"^{re.escape(repo)}\\|") for repo in repos]
        return list(
            self._database["repo_windows"].find(
                {"_id": {"$in": prefixes}}, {"repo": 1, "windowStart": 1, "attention": 1}
            )
        )

    def lookup(self, text: str, limit: int) -> list[Document]:
        """Repos whose name contains `text`, any case; the ones with the most attention first."""
        pattern = {"$regex": re.escape(text), "$options": "i"}
        fields = {"peakAttention": 1, "totalStars": 1, "totalForks": 1, "description": 1}
        found = list(
            self._database["repos"]
            .find({"_id": pattern, "peakAttention": {"$exists": True}}, fields)
            .sort([("peakAttention", DESCENDING), ("_id", 1)])
            .limit(limit)
        )
        if len(found) < limit:  # then repos StarStorm only knows from their description
            seen = {document["_id"] for document in found}
            more = self._database["repos"].find({"_id": pattern}, fields).limit(limit * 2)
            found += [document for document in more if document["_id"] not in seen][: limit - len(found)]
        return found
