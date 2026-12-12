"""The read-only source badge shown on every page (FR-011, F13)."""

from app.core.mongo import Document
from app.repositories.status import StatusRepository
from app.schemas.status import Status


def badge_label(status: Document) -> str:
    """The badge's text. Parts the producer hasn't written yet are left out."""
    if status.get("source") == "live":
        return "Live, about 1 h behind"
    parts = ["Replay"]
    if status.get("speed") is not None:
        parts.append(f"{status['speed']}x")
    if status.get("githubTime") is not None:
        parts.append(f"GitHub time {status['githubTime']:%H:%M} UTC")
    return " · ".join(parts)


def get_status(repository: StatusRepository) -> Status:
    document = repository.get()
    if document is None:
        return Status(available=False)
    return Status(available=True, label=badge_label(document), **without_id(document))


def without_id(document: Document) -> Document:
    return {field: value for field, value in document.items() if field != "_id"}
