from typing import Annotated

from fastapi import APIRouter, Query, Request

from app.api.dependencies import SearchEngineDep
from app.core.errors import ApiError
from app.schemas.galaxy import MapDistrict, MapPoint, MeaningMap, MeaningRoute, RoutedRepo
from app.search.embedder import trim
from app.search.galaxy import GalaxyMap, route_points
from app.services.search import LABELS

router = APIRouter(prefix="/meaning-map", tags=["search"])

SHOWN = 1_500


def _map(request: Request) -> GalaxyMap:
    return request.app.state.galaxy


@router.get("")
def meaning_map(request: Request) -> MeaningMap:
    """Every repo Q1 saw that has an embedding, and a stable sample of the others, placed by meaning."""
    layout = _map(request).layout()
    if layout is None:
        return MeaningMap(ready=False)
    return MeaningMap(
        ready=True,
        embedded=layout.embedded,
        points=[
            MapPoint(
                repo=point.repo,
                x=point.x,
                y=point.y,
                district=point.district,
                attention=point.attention,
                stars=point.stars,
                readme=point.text_source == "readme",
            )
            for point in layout.points
        ],
        districts=[MapDistrict(**district.__dict__) for district in layout.districts],
    )


@router.get("/route")
def route(
    request: Request,
    engine: SearchEngineDep,
    q: Annotated[str, Query(max_length=500, description="E.g. vector database in rust")] = "",
) -> MeaningRoute:
    """A free-text search drawn on the map: the same LSH and cosine steps as /search."""
    if not trim(q):
        raise ApiError(422, "query_blank", "Type something to search for.")
    layout = _map(request).layout()
    if layout is None:
        raise ApiError(503, "search_unavailable", "The map of meaning needs at least 20 embedded repos.")
    embedding, keys, candidates, hits = engine.route(q)
    (x, y), placed = route_points(layout, embedding, candidates)
    where = {name: (px, py) for name, px, py in placed}
    return MeaningRoute(
        x=float(x),
        y=float(y),
        bandKeys=keys,
        candidates=len(candidates),
        shown=[RoutedRepo(repo=name, x=px, y=py) for name, px, py in placed[:SHOWN]],
        results=[
            RoutedRepo(
                repo=hit.repo,
                x=where[hit.repo][0],
                y=where[hit.repo][1],
                score=hit.score,
                label=LABELS.get(hit.text_source, hit.text_source),
            )
            for hit in hits
            if hit.repo in where
        ],
    )
