"""The results of the batch jobs: `insights` (4 documents per day) and `eval_runs` (one per setting)."""

from collections.abc import Mapping
from datetime import datetime
from typing import Any

from app.core.mongo import Document, ReadOnlyDatabase


class InsightsRepository:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._collection = database["insights"]

    def days(self) -> list[datetime]:
        """The start of every day that has insights, newest first."""
        days = {insight["from"] for insight in self._collection.find({}, {"from": 1}) if "from" in insight}
        return sorted(days, reverse=True)

    def of_day(self, start: datetime) -> list[Document]:
        return list(self._collection.find({"from": start}))


class EvalRunsRepository:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._collection = database["eval_runs"]

    def find(self, query: Mapping[str, Any]) -> list[Document]:
        return list(self._collection.find(query))
