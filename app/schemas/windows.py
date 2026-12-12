from datetime import datetime

from pydantic import BaseModel, Field


class RepoScore(BaseModel):
    repo: str
    attention: int


class TopWindow(BaseModel):
    windowStart: datetime
    windowEnd: datetime | None = None
    top10Approx: list[RepoScore] = Field(
        default=[], description="The Count-Min Sketch's answer, with its estimated attention. This is shown."
    )
    top10Exact: list[RepoScore] = Field(default=[], description="The exact top 10, for comparison.")
    distinctUsersApprox: int | None = Field(default=None, description="HyperLogLog++ estimate.")
    distinctUsersExact: int | None = None
    totalEvents: int | None = None
    noActivity: bool = Field(description="No repo got a star or a fork in this window.")


class Top(BaseModel):
    window: TopWindow | None = Field(description="Null until the first window is finished.")


class WindowPoint(BaseModel):
    windowStart: datetime
    distinctUsersApprox: int | None = None
    distinctUsersExact: int | None = None
    totalEvents: int | None = None


class WindowSeries(BaseModel):
    items: list[WindowPoint] = Field(description="Oldest first.")
