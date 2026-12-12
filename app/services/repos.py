"""Repo detail (US3): what a repo is, and how its attention went."""

from app.core.documents import present
from app.core.errors import ApiError
from app.repositories.alerts import AlertsRepository
from app.repositories.repos import ReposRepository
from app.schemas.alerts import Alert
from app.schemas.repos import Baseline, Repo, RepoWindow
from app.search.vectors import is_searchable


def get_repo(repos: ReposRepository, alerts: AlertsRepository, repo: str) -> Repo:
    document = repos.get(repo)
    history = repos.history(repo)
    if document is None:
        # Q1 writes a new repo's windows a moment before its `repos` document.
        if not history:
            raise ApiError(404, "repo_not_found", f"StarStorm hasn't seen a repository called {repo}.")
        document = {"_id": repo}

    baseline = repos.baseline(repo)
    return Repo(
        **present(document),
        searchable=is_searchable(document),
        baseline=Baseline(**present(baseline)) if baseline else None,
        history=[
            RepoWindow(**{"windowStart": row["_id"].rpartition("|")[2]} | present(row)) for row in history
        ],
        alerts=[Alert.from_document(alert) for alert in alerts.of_repo(repo)],
    )
