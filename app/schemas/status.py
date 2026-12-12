from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class Status(BaseModel):
    """The source badge: the producer's `status` document plus its text.

    Fields the document doesn't have are left out, e.g. `speed` in live mode.
    """

    available: bool = Field(description="False until the producer has started; nothing else is sent then.")
    label: str = Field(default="", description='E.g. "Replay · 10x · GitHub time 15:05 UTC".')
    source: Literal["replay", "live"] | str = ""
    speed: int | None = None
    githubTime: datetime | None = Field(default=None, description="Event time reached: the last update.")
    lastFile: str | None = None
    nextFileExpectedAt: datetime | None = None
    delayed: bool = Field(default=False, description="The next GH Archive file is over 30 minutes late.")
    updatedAt: datetime | None = None
