from typing import Annotated

from fastapi import APIRouter, Query

from app.api.dependencies import DatabaseDep, SearchEngineDep
from app.repositories.repos import ReposRepository
from app.schemas.search import SearchResults
from app.services import search as service

router = APIRouter(tags=["search"])


@router.get("/search")
def search(
    engine: SearchEngineDep,
    q: Annotated[str, Query(max_length=500, description="E.g. vector database in rust")] = "",
) -> SearchResults:
    """The repos closest in meaning to a free-text query.

    422 `query_blank` for an empty query; 503 `search_unavailable` until the enricher has written
    `lsh_config`, or without the embedding model.
    """
    return service.search(engine, q)


@router.get("/repos/{owner}/{name}/similar")
def similar(owner: str, name: str, database: DatabaseDep, engine: SearchEngineDep) -> SearchResults:
    """The repos most like this one, by its stored embedding.

    404 `repo_not_found`; 409 `repo_not_searchable` when it has no usable embedding; 503
    `search_unavailable` until the enricher has written `lsh_config`.
    """
    return service.similar_repos(engine, ReposRepository(database), f"{owner}/{name}")
