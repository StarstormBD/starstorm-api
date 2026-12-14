from pydantic import BaseModel, Field


class MapPoint(BaseModel):
    repo: str
    x: float
    y: float
    district: int
    attention: int | None = Field(default=None, description="Peak attention in one window, if Q1 saw it.")
    stars: int | None = None
    readme: bool = Field(description="Placed by its README; otherwise by its description only.")


class MapDistrict(BaseModel):
    id: int
    label: str = Field(description="The words its repos' descriptions use more than the rest of the map.")
    x: float
    y: float
    size: int


class MeaningMap(BaseModel):
    """Repos placed by meaning: x and y are the two principal components of their embeddings, about -1..1."""

    ready: bool = Field(description="False until at least 20 repos have an embedding.")
    embedded: int = Field(default=0, description="Repos with an embedding in MongoDB.")
    points: list[MapPoint] = []
    districts: list[MapDistrict] = []


class RoutedRepo(BaseModel):
    repo: str
    x: float
    y: float
    score: float | None = None
    label: str | None = None


class MeaningRoute(BaseModel):
    """A search drawn on the map: where the query lands and how LSH narrowed the repos down."""

    x: float
    y: float
    bandKeys: list[str] = Field(description="The query's LSH band keys, one per band.")
    candidates: int = Field(description="Repos sharing at least one band key: compared exactly.")
    shown: list[RoutedRepo] = Field(description="Up to 1,500 of the candidates, placed on the map.")
    results: list[RoutedRepo] = Field(description="The top 10 by exact cosine similarity, best first.")
