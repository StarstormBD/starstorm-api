from typing import Annotated

from fastapi import APIRouter, Query

from app.api.dependencies import DatabaseDep
from app.repositories.alerts import AlertsRepository
from app.schemas.alerts import AlertPage, AlertStatus, CategoryFilter
from app.services.alerts import get_alerts

router = APIRouter(tags=["alerts"])


@router.get("/alerts", response_model_exclude_unset=True)
def alerts(
    database: DatabaseDep,
    status: AlertStatus | None = None,
    suspicious: Annotated[
        bool | None,
        Query(description="`true` keeps only alerts flagged suspicious, `false` only the others."),
    ] = None,
    category: CategoryFilter | None = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> AlertPage:
    """The alert feed: active alerts first, then by the episode's start, newest first."""
    return get_alerts(AlertsRepository(database), status, suspicious, category, limit, offset)
