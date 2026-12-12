"""Times as the pipeline writes them into `_id`s: ISO-8601 in UTC, to the second, ending in Z."""

from datetime import UTC, datetime


def to_utc(time: datetime) -> datetime:
    """The same moment in UTC. A time without a zone is taken as UTC, like every time in StarStorm."""
    return time.replace(tzinfo=UTC) if time.tzinfo is None else time.astimezone(UTC)


def to_id(time: datetime) -> str:
    """E.g. "2025-03-12T15:05:00Z". Text order is time order, so these can be compared as they are."""
    return to_utc(time).strftime("%Y-%m-%dT%H:%M:%SZ")
