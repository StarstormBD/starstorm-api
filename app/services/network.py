"""The Network page, the day's leaderboard and the repo lookup."""

from collections import defaultdict
from datetime import UTC, datetime

from app.core.cache import TtlCache
from app.core.documents import present
from app.repositories.network import NetworkRepository
from app.repositories.status import StatusRepository
from app.schemas.network import (
    AlertCounts,
    Leader,
    LeaderAlert,
    Leaderboard,
    Lookup,
    LookupHit,
    PipelineStats,
    RepoCounts,
    Timeline,
    TimelinePoint,
)

WINDOW_SECONDS = 300
_scans = TtlCache(seconds=10)  # whole-collection scans: repos and alerts
_leaders = TtlCache(seconds=15)


def get_pipeline(network: NetworkRepository, statuses: StatusRepository) -> PipelineStats:
    status = present(statuses.get() or {})
    windows = network.windows(288)

    events_by_type: dict[str, int] = defaultdict(int)
    for window in windows:
        for event_type, count in (window.get("eventsByType") or {}).items():
            events_by_type[event_type] += int(count)
    finished = [window for window in windows if window.get("totalEvents") is not None]
    latest = finished[-1] if finished else None

    speed = status.get("speed")
    rate = None
    if latest is not None:
        real_seconds = (
            WINDOW_SECONDS / speed if status.get("source") == "replay" and speed else WINDOW_SECONDS
        )
        rate = latest["totalEvents"] / real_seconds

    github_time, latest_end = status.get("githubTime"), latest.get("windowEnd") if latest else None
    lag = (github_time - latest_end).total_seconds() if github_time and latest_end else None

    repos = _scans.get(("repos", network.cache_key), network.repo_counts)
    alerts = _scans.get(("alerts", network.cache_key), network.alert_counts)

    def in_status(name: str) -> int:
        return int(repos.get(name, {}).get("repos", 0))

    return PipelineStats(
        generatedAt=datetime.now(UTC),
        source=status.get("source"),
        speed=speed,
        githubTime=github_time,
        lastFile=status.get("lastFile"),
        windows=len(finished),
        latestWindowStart=latest["_id"] if latest else None,
        latestWindowEnd=latest_end,
        events=sum(int(window["totalEvents"]) for window in finished),
        eventsByType=dict(sorted(events_by_type.items(), key=lambda item: -item[1])),
        latestEvents=int(latest["totalEvents"]) if latest else None,
        eventsPerSecond=rate,
        watermarkLagSeconds=lag,
        repoWindows=network.estimated("repo_windows"),
        repos=RepoCounts(
            total=sum(int(row["repos"]) for row in repos.values()),
            tracked=sum(int(row["tracked"]) for row in repos.values()),
            embedded=sum(int(row["embedded"]) for row in repos.values()),
            fetched=in_status("fetched"),
            pending=in_status("pending"),
            notFound=in_status("not_found"),
        ),
        alerts=AlertCounts(**{key: int(value) for key, value in alerts.items() if key != "_id"}),
        baselines=network.estimated("baselines"),
        evalRuns=network.estimated("eval_runs"),
        insights=network.estimated("insights"),
    )


def get_timeline(network: NetworkRepository, limit: int) -> Timeline:
    items = []
    for window in network.windows(limit):
        approx, exact = window.get("distinctUsersApprox"), window.get("distinctUsersExact")
        top_approx, top_exact = window.get("top10Approx"), window.get("top10Exact")
        overlap = None
        if top_approx is not None and top_exact is not None:
            overlap = len({row["repo"] for row in top_approx} & {row["repo"] for row in top_exact})
        items.append(
            TimelinePoint(
                windowStart=window["_id"],
                totalEvents=window.get("totalEvents"),
                eventsByType={key: int(value) for key, value in (window.get("eventsByType") or {}).items()},
                distinctUsersApprox=approx,
                distinctUsersExact=exact,
                hllError=(approx - exact) / exact if approx is not None and exact else None,
                top10Overlap=overlap,
                topRepo=top_exact[0]["repo"] if top_exact else None,
                topAttention=top_exact[0]["attention"] if top_exact else None,
            )
        )
    return Timeline(items=items)


def get_leaderboard(network: NetworkRepository, limit: int) -> Leaderboard:
    return _leaders.get(("leaders", network.cache_key, limit), lambda: _leaderboard(network, limit))


def _leaderboard(network: NetworkRepository, limit: int) -> Leaderboard:
    leaders = network.leaders(limit)
    names = [leader["_id"] for leader in leaders]

    alerts: dict[str, list] = defaultdict(list)
    for alert in network.alerts_of(names):
        alerts[alert["repo"]].append(alert)
    history: dict[str, list] = defaultdict(list)
    for row in network.history_of(names):
        history[row["repo"]].append((row["windowStart"], int(row.get("attention", 0))))

    items = []
    for leader in leaders:
        repo, found = leader["_id"], alerts.get(leader["_id"], [])
        summary = None
        if found:
            categories = [alert["category"] for alert in found if alert.get("category")]
            summary = LeaderAlert(
                count=len(found),
                active=any(alert.get("status") == "active" for alert in found),
                suspicious=any(alert.get("suspicious") for alert in found),
                category=categories[0] if categories else None,
            )
        fields = present(leader)
        items.append(
            Leader(
                repo=repo,
                attention=int(fields.get("attention", 0)),
                totalStars=int(fields.get("totalStars", 0)),
                totalForks=int(fields.get("totalForks", 0)),
                peakAttention=fields.get("peakAttention"),
                firstSeen=fields.get("firstSeen"),
                lastSeen=fields.get("lastSeen"),
                description=fields.get("description"),
                alerts=summary,
                history=sorted(history.get(repo, [])),
            )
        )
    return Leaderboard(items=items)


def lookup(network: NetworkRepository, text: str, limit: int) -> Lookup:
    text = text.strip()
    if not text:
        return Lookup(items=[])
    return Lookup(
        items=[
            LookupHit(repo=document["_id"], **{k: v for k, v in present(document).items() if k != "_id"})
            for document in network.lookup(text, limit)
        ]
    )
