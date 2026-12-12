"""Free-text search and similar repos (US6, FR-014), with the answers for when there is nothing to show."""

from app.core.errors import ApiError
from app.repositories.repos import ReposRepository
from app.schemas.search import SearchResult, SearchResults
from app.search.embedder import trim
from app.search.engine import Results, SearchEngine
from app.search.vectors import is_searchable, usable_embedding

LABELS = {"readme": "README", "description": "description only"}


def search(engine: SearchEngine, query: str) -> SearchResults:
    if not trim(query):
        raise ApiError(422, "query_blank", "Type something to search for.")
    return _answer(engine.search(query))


def similar_repos(engine: SearchEngine, repos: ReposRepository, repo: str) -> SearchResults:
    document = repos.embedding(repo)
    if document is None:
        raise ApiError(404, "repo_not_found", f"StarStorm hasn't seen a repository called {repo}.")
    if not is_searchable(document):
        raise ApiError(409, "repo_not_searchable", f"{repo} has no README or description to compare.")
    return _answer(engine.similar_to(repo, usable_embedding(document["embedding"])))


def _answer(found: Results) -> SearchResults:
    return SearchResults(
        results=[
            SearchResult(repo=hit.repo, score=hit.score, label=LABELS.get(hit.text_source, hit.text_source))
            for hit in found.hits
        ],
        candidates=found.candidates,
    )
