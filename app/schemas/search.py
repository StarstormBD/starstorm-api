from pydantic import BaseModel, Field


class SearchResult(BaseModel):
    repo: str
    score: float = Field(description="Cosine similarity: 1 is the same meaning.")
    label: str = Field(description='What was compared: "README" or "description only".')


class SearchResults(BaseModel):
    """At most 10, best first. Empty when no repo shares a band key with the query: that isn't an error."""

    results: list[SearchResult]
    candidates: int = Field(description="How many repos shared a band key and were compared exactly.")
