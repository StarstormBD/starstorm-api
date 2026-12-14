from typing import Annotated

from fastapi import APIRouter, Query

from app.api.dependencies import DatabaseDep
from app.repositories.network import NetworkRepository
from app.repositories.status import StatusRepository
from app.schemas.network import Leaderboard, Lookup, PipelineStats, Timeline
from app.services import network as service

router = APIRouter(tags=["network"])


@router.get("/pipeline", response_model_exclude_unset=True)
def pipeline(database: DatabaseDep) -> PipelineStats:
    """Live counts for every stage of the pipeline, read from MongoDB: events, windows, repos, embeddings,
    alerts, baselines. The events per second are derived from the latest window and the replay speed."""
    return service.get_pipeline(NetworkRepository(database), StatusRepository(database))


@router.get("/timeline")
def timeline(database: DatabaseDep, limit: Annotated[int, Query(ge=1, le=500)] = 288) -> Timeline:
    """Per finished window, oldest first: the event mix, HyperLogLog against exact distinct users, and how
    many of the Count-Min Sketch's top 10 are in the exact top 10."""
    return service.get_timeline(NetworkRepository(database), limit)


@router.get("/leaderboard")
def leaderboard(database: DatabaseDep, limit: Annotated[int, Query(ge=1, le=100)] = 25) -> Leaderboard:
    """The repos with the most attention over everything replayed so far, with their alerts and history."""
    return service.get_leaderboard(NetworkRepository(database), limit)


@router.get("/lookup")
def lookup(
    database: DatabaseDep,
    q: Annotated[str, Query(max_length=100, description="Part of a repo's owner/name, any case.")] = "",
    limit: Annotated[int, Query(ge=1, le=20)] = 8,
) -> Lookup:
    """Repos by name, for the "where to?" box: the ones with the most attention first."""
    return service.lookup(NetworkRepository(database), q, limit)
