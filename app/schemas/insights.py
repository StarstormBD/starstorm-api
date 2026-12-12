import datetime as dt
from typing import Generic, TypeVar

from pydantic import BaseModel, Field

Row = TypeVar("Row", bound=BaseModel)


class PeakHour(BaseModel):
    hour: int = Field(description="0 to 23, UTC.")
    eventType: str
    events: int
    windows: int = Field(
        description="5-minute windows stored for this hour. Compare hours by events / windows."
    )


class TrendDuration(BaseModel):
    repo: str
    alertId: str
    start: dt.datetime
    end: dt.datetime
    durationMinutes: int


class CategoryCount(BaseModel):
    category: str = Field(description="One of the six categories, or `unexplained`.")
    alerts: int


class TrendingLead(BaseModel):
    """A repo on GitHub's Trending page, and our alert for it if there was one."""

    repo: str
    firstTrendingAt: dt.datetime = Field(description="The first archived Trending page that lists it.")
    alreadyTrending: bool = Field(description="It was listed before the day began.")
    peakAttention: int
    alertId: str | None = None
    alertStart: dt.datetime | None = None
    hoursEarlier: float | None = Field(
        default=None, description="Our alert before Trending; negative if Trending was first."
    )


class Insight(BaseModel, Generic[Row]):
    computedAt: dt.datetime | None = None
    rows: list[Row]


class DayInsights(BaseModel):
    """One day's insights, named as in MongoDB. Null when the batch job didn't write one: live days have no
    `trending_lead`, for example."""

    day: dt.date | None = Field(description="Null when no day has insights yet.")
    peak_hours: Insight[PeakHour] | None
    trend_duration: Insight[TrendDuration] | None
    top_categories: Insight[CategoryCount] | None
    trending_lead: Insight[TrendingLead] | None


class InsightDays(BaseModel):
    items: list[dt.date] = Field(description="Newest first.")
