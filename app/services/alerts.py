"""The alert feed (US2, US4, FR-011): active alerts on top, then the newest first."""

from typing import Any

from app.core.documents import present
from app.repositories.alerts import AlertsRepository
from app.schemas.alerts import Alert, AlertPage, AlertStatus, CategoryFilter


def alert_filter(
    status: AlertStatus | None, suspicious: bool | None, category: CategoryFilter | None
) -> dict[str, Any]:
    query: dict[str, Any] = {}
    if status is not None:
        query["status"] = status.value
    if suspicious is not None:
        query["suspicious"] = suspicious
    if category is CategoryFilter.unexplained:
        query["category"] = None  # in MongoDB this matches a null and a missing category
    elif category is not None:
        query["category"] = category.value
    return query


def get_alerts(
    repository: AlertsRepository,
    status: AlertStatus | None,
    suspicious: bool | None,
    category: CategoryFilter | None,
    limit: int,
    offset: int,
) -> AlertPage:
    query = alert_filter(status, suspicious, category)
    return AlertPage(
        items=[Alert(**present(document)) for document in repository.page(query, limit, offset)],
        total=repository.count(query),
    )
