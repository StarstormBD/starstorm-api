"""One repo's documents: `repos`, its rows in `repo_windows` and its `baselines` document."""

from pymongo import ASCENDING

from app.core.mongo import Document, ReadOnlyDatabase
from app.repositories.prefixes import of_repo

HISTORY_FIELDS = {"windowStart": 1, "stars": 1, "forks": 1, "attention": 1}


class ReposRepository:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._repos = database["repos"]
        self._repo_windows = database["repo_windows"]
        self._baselines = database["baselines"]

    def get(self, repo: str) -> Document | None:
        """The whole document but the band keys. The embedding is read to see whether it is usable."""
        return self._repos.find_one({"_id": repo}, {"lshBands": 0})

    def embedding(self, repo: str) -> Document | None:
        """What a similar-repos lookup starts from, or None for a repo that isn't in `repos`."""
        return self._repos.find_one({"_id": repo}, {"embedding": 1, "textSource": 1})

    def history(self, repo: str) -> list[Document]:
        """The repo's windows with stars or forks, oldest first. Quiet windows have no row."""
        return list(self._repo_windows.find(of_repo(repo), HISTORY_FIELDS).sort("_id", ASCENDING))

    def baseline(self, repo: str) -> Document | None:
        return self._baselines.find_one({"_id": repo})
