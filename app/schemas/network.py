from datetime import datetime

from pydantic import BaseModel, Field


class RepoCounts(BaseModel):
    total: int = Field(description="Documents in `repos`.")
    tracked: int = Field(description="Seen by Q1: they got a star or a fork.")
    embedded: int = Field(description="With an embedding and LSH band keys: searchable.")
    fetched: int = Field(description="README and topics fetched from GitHub by the enricher.")
    pending: int = Field(description="Known only from a CreateEvent description, waiting for GitHub.")
    notFound: int


class AlertCounts(BaseModel):
    total: int = 0
    active: int = 0
    suspicious: int = 0
    explained: int = Field(default=0, description="With the LLM's category and reason.")


class PipelineStats(BaseModel):
    """Everything the Network page counts, from MongoDB alone. Derived values say how they are derived."""

    generatedAt: datetime
    source: str | None = None
    speed: int | None = None
    githubTime: datetime | None = None
    lastFile: str | None = None
    windows: int = Field(description="5-minute windows Q1 has finished.")
    latestWindowStart: datetime | None = None
    latestWindowEnd: datetime | None = None
    events: int = Field(description="Non-bot, de-duplicated events counted by Q1 in all finished windows.")
    eventsByType: dict[str, int]
    latestEvents: int | None = Field(default=None, description="Events of the latest finished window.")
    eventsPerSecond: float | None = Field(
        default=None,
        description="The latest window's events over the real time it took: 300 s / replay speed in replay "
        "mode, 300 s in live mode.",
    )
    watermarkLagSeconds: float | None = Field(
        default=None, description="GitHub time reached by the producer minus the end of Q1's latest window."
    )
    repoWindows: int
    repos: RepoCounts
    alerts: AlertCounts
    baselines: int
    evalRuns: int
    insights: int


class TimelinePoint(BaseModel):
    windowStart: datetime
    totalEvents: int | None = None
    eventsByType: dict[str, int] = {}
    distinctUsersApprox: int | None = None
    distinctUsersExact: int | None = None
    hllError: float | None = Field(default=None, description="(approx − exact) / exact.")
    top10Overlap: int | None = Field(
        default=None, description="Repos in both the Count-Min Sketch's top 10 and the exact top 10."
    )
    topRepo: str | None = Field(default=None, description="First in the exact top 10.")
    topAttention: int | None = None


class Timeline(BaseModel):
    items: list[TimelinePoint] = Field(description="Oldest first.")


class LeaderAlert(BaseModel):
    count: int
    active: bool
    suspicious: bool
    category: str | None = None


class Leader(BaseModel):
    repo: str
    attention: int = Field(description="Stars + 2 × forks over everything replayed so far.")
    totalStars: int = 0
    totalForks: int = 0
    peakAttention: int | None = None
    firstSeen: datetime | None = None
    lastSeen: datetime | None = None
    description: str | None = None
    alerts: LeaderAlert | None = None
    history: list[tuple[datetime, int]] = Field(
        default=[], description="(window start, attention) for each window with attention, oldest first."
    )


class Leaderboard(BaseModel):
    items: list[Leader]


class LookupHit(BaseModel):
    repo: str
    peakAttention: int | None = None
    totalStars: int | None = None
    description: str | None = None


class Lookup(BaseModel):
    items: list[LookupHit]
