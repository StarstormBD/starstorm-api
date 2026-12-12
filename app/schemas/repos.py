from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.alerts import Alert


class Baseline(BaseModel):
    meanAttention: float | None = Field(default=None, description="Per 5-minute window, quiet ones included.")
    stddevAttention: float | None = None
    windows: int | None = Field(default=None, description="Windows averaged over: 576 for 2 full days.")
    days: list[str] | None = None
    computedAt: datetime | None = None


class RepoWindow(BaseModel):
    windowStart: datetime
    stars: int = 0
    forks: int = 0
    attention: int = 0


class Repo(BaseModel):
    """One repo. It can have only Q1's fields (seen, never enriched) or only the enricher's (a new repo with
    a description and no stars yet). Fields without a value are left out."""

    id: str = Field(alias="_id", description="owner/name")

    # Q1
    firstSeen: datetime | None = None
    lastSeen: datetime | None = None
    totalStars: int | None = None
    totalForks: int | None = None
    peakAttention: int | None = Field(default=None, description="Highest attention in one window.")

    # The enricher
    enrichStatus: Literal["pending", "fetched", "not_found"] | str | None = None
    enrichedAt: datetime | None = None
    description: str | None = Field(default=None, description="Untrusted text.")
    topics: list[str] | None = None
    readme: str | None = Field(default=None, description="Untrusted Markdown: sanitize it before showing it.")
    textSource: Literal["readme", "description"] | str | None = None

    searchable: bool = Field(description="Has a usable embedding, so it has similar repos.")
    baseline: Baseline | None = Field(description="Null when the repo had no attention in the baseline days.")
    history: list[RepoWindow] = Field(description="Oldest first. Windows without attention are not listed.")
    alerts: list[Alert] = Field(description="Newest first.")
