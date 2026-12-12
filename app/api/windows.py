from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Query

from app.api.dependencies import DatabaseDep
from app.repositories.windows import WindowsRepository
from app.schemas.windows import Top, WindowSeries
from app.services.windows import get_series, get_top

router = APIRouter(tags=["rising now"])

ONE_DAY = 288  # 5-minute windows


@router.get("/top", response_model_exclude_unset=True)
def top(
    database: DatabaseDep,
    window: Annotated[
        datetime | None, Query(description="A window's start, e.g. 2025-03-12T15:05:00Z.")
    ] = None,
) -> Top:
    """The top 10 repos of the latest finished window, or of the one asked for, by attention.

    Attention is stars + 2 × forks. 404 `window_not_found` for a window that doesn't exist.
    """
    return get_top(WindowsRepository(database), window)


@router.get("/windows", response_model_exclude_unset=True)
def windows(
    database: DatabaseDep,
    from_: Annotated[
        datetime | None, Query(alias="from", description="First window start, included.")
    ] = None,
    to: Annotated[datetime | None, Query(description="Last window start, not included.")] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = ONE_DAY,
) -> WindowSeries:
    """The distinct-users line chart: the newest `limit` windows of the range, oldest first."""
    return get_series(WindowsRepository(database), from_, to, limit)
