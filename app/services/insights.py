"""The day's four insights (US7), as the batch job stored them."""

from datetime import UTC, date, datetime, time

from pydantic import BaseModel

from app.core.documents import present
from app.repositories.batch import InsightsRepository
from app.schemas.insights import (
    CategoryCount,
    DayInsights,
    Insight,
    InsightDays,
    PeakHour,
    TrendDuration,
    TrendingLead,
)

ROWS: dict[str, type[BaseModel]] = {
    "peak_hours": PeakHour,
    "trend_duration": TrendDuration,
    "top_categories": CategoryCount,
    "trending_lead": TrendingLead,
}


def get_days(repository: InsightsRepository) -> InsightDays:
    return InsightDays(items=[start.date() for start in repository.days()])


def get_insights(repository: InsightsRepository, day: date | None) -> DayInsights:
    """The insights of `day`, by default the newest day that has any."""
    if day is None:
        days = repository.days()
        day = days[0].date() if days else None
    documents = repository.of_day(datetime.combine(day, time(), UTC)) if day else []

    insights = dict.fromkeys(ROWS)  # null until found
    for document in documents:
        query = document.get("query")
        if query in ROWS:
            rows = [ROWS[query](**present(row)) for row in document.get("rows") or []]
            insights[query] = Insight[ROWS[query]](**present(document) | {"rows": rows})
    return DayInsights(day=day, **insights)
