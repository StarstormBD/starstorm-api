from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, Field


class AlertStatus(StrEnum):
    active = "active"
    closed = "closed"


class CategoryFilter(StrEnum):
    """The explainer's six categories, plus `unexplained` for alerts it hasn't answered (or never will)."""

    ai_agent = "ai_agent"
    mcp_server_or_claude_skill = "mcp_server_or_claude_skill"
    dev_tool = "dev_tool"
    security = "security"
    learning_resource = "learning_resource"
    other = "other"
    unexplained = "unexplained"


class Alert(BaseModel):
    """One spike episode. Fields without a value are left out: `end` while the alert is active, `baseline`
    when the repo has none, and `category`, `reason` and `explainedAt` until the LLM has answered."""

    id: str = Field(alias="_id", description="The same for the whole episode: replace a row by this.")
    repo: str
    status: AlertStatus | str
    start: datetime = Field(description="Start of the first spiking window.")
    end: datetime | None = Field(default=None, description="End of the last spiking window, once closed.")
    durationMinutes: int | None = None
    latestScore: int | None = None
    peakScore: int | None = None
    baseline: float | None = Field(default=None, description="The repo's mean attention per 5 minutes.")
    rule: str | None = None
    suspicious: bool | None = Field(default=None, description="Over half of its stars are from star farms.")
    starFarmShare: float | None = None
    updatedAt: datetime | None = None
    category: str | None = None
    reason: str | None = Field(default=None, description="Written by an LLM: show it as plain text.")
    explainedAt: datetime | None = None


class AlertPage(BaseModel):
    items: list[Alert]
    total: int = Field(description="How many alerts match the filters, over all pages.")
