from datetime import datetime

from pydantic import BaseModel


class WindowChange(BaseModel):
    """A new window is finished: load /top and /windows again."""

    window: datetime
