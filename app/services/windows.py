"""Rising now: the top 10 of a window, and the distinct-users series (US1, F2, F3)."""

from datetime import datetime

from app.core.documents import present
from app.core.errors import ApiError
from app.core.mongo import Document
from app.core.times import to_id
from app.repositories.windows import WindowsRepository
from app.schemas.windows import Top, TopWindow, WindowPoint, WindowSeries


def get_top(repository: WindowsRepository, window: datetime | None) -> Top:
    """The latest finished window, or the one starting at `window`."""
    if window is None:
        document = repository.latest_with_top10()
        if document is None:
            return Top(window=None)
    else:
        document = repository.get(to_id(window))
        if document is None:
            raise ApiError(404, "window_not_found", f"There is no window starting at {to_id(window)}.")
    # A window asked for by its start may still be waiting for its top 10: that isn't "no activity".
    no_activity = document.get("top10Approx") == []
    return Top(window=TopWindow(**_with_start(document), noActivity=no_activity))


def _with_start(document: Document) -> Document:
    """Any field but `_id` may be missing, and the `_id` is the window's start."""
    return {"windowStart": document["_id"]} | present(document)


def get_series(
    repository: WindowsRepository, start: datetime | None, end: datetime | None, limit: int
) -> WindowSeries:
    documents = repository.newest(to_id(start) if start else None, to_id(end) if end else None, limit)
    return WindowSeries(items=[WindowPoint(**_with_start(document)) for document in documents])
