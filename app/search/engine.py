"""Search by meaning and similar repos (F12, US6): the same steps as the Scala `SimilarRepos`.

1. Band keys of the query's embedding, from the stored `lsh_config`.
2. Candidates: every repo that shares at least one key, one indexed query.
3. Exact cosine similarity with each of them.
"""

import logging
import time
from dataclasses import dataclass
from pathlib import Path
from threading import Lock
from typing import Any, Protocol

import numpy as np

from app.search.embedder import Embedder, has_model
from app.search.lsh import LshIndex
from app.search.ranker import Hit, rank

log = logging.getLogger(__name__)


class SearchUnavailableError(Exception):
    """Search can't run yet: the enricher hasn't written `lsh_config`, or the model isn't there."""


class SearchData(Protocol):
    """What search reads. app/repositories/search.py reads it from MongoDB."""

    def lsh_config(self) -> dict[str, Any] | None: ...

    def candidates(self, band_keys: list[str], exclude: str | None) -> list[dict[str, Any]]: ...


@dataclass(frozen=True)
class Results:
    hits: list[Hit]
    candidates: int  # how many repos shared a band key


class SearchEngine:
    def __init__(self, data: SearchData, model_dir: Path) -> None:
        self._data = data
        self._model_dir = model_dir
        self._lock = Lock()
        self._embedder: Embedder | None = None
        self._index: LshIndex | None = None

    def search(self, text: str) -> Results:
        """The repos whose README or description is closest in meaning to `text`, which must not be blank."""
        started = time.perf_counter()
        index = self.index()
        embedding = self.embedder().embed(text)
        return self._closest(index, embedding, None, started)

    def route(self, text: str) -> tuple[np.ndarray, list[str], list[dict[str, Any]], list[Hit]]:
        """The search, step by step, for the map of meaning: the query's embedding, its band keys, every
        candidate that shares a key (with its embedding) and the top 10. The same steps as `search`."""
        index = self.index()
        embedding = self.embedder().embed(text)
        keys = index.band_keys(embedding)
        candidates = self._data.candidates(keys, None)
        return embedding, keys, candidates, rank(embedding, candidates)

    def similar_to(self, repo: str, embedding: np.ndarray) -> Results:
        """The repos closest to `repo`, by its stored embedding as it is. Never the repo itself."""
        return self._closest(self.index(), embedding, repo, time.perf_counter())

    def warm_up(self) -> None:
        """Loads the model before the first search needs it, if it is there."""
        try:
            self.embedder()
        except Exception as error:
            log.warning("Search isn't ready: %s", error)

    def embedder(self) -> Embedder:
        """The model, loaded once, at the first use."""
        with self._lock:
            if self._embedder is None:
                if not has_model(self._model_dir):
                    raise SearchUnavailableError(f"The embedding model isn't in {self._model_dir}.")
                self._embedder = Embedder(self._model_dir)
            return self._embedder

    def index(self) -> LshIndex:
        """The stored hyperplanes, read once: the enricher writes them once and never changes them."""
        with self._lock:
            if self._index is None:
                document = self._data.lsh_config()
                if document is None:
                    raise SearchUnavailableError("There is no lsh_config yet: the enricher writes it.")
                try:
                    self._index = LshIndex.from_document(document)
                except ValueError as error:
                    raise SearchUnavailableError(str(error)) from error
            return self._index

    def _closest(
        self, index: LshIndex, embedding: np.ndarray, exclude: str | None, started: float
    ) -> Results:
        keys = index.band_keys(embedding)
        embedded = time.perf_counter()
        candidates = self._data.candidates(keys, exclude)
        read = time.perf_counter()
        hits = rank(embedding, candidates)
        done = time.perf_counter()
        log.info(
            "%s: %d band keys, %d candidates, %.0f ms (embed and keys %.0f, MongoDB %.0f, rank %.0f)",
            f"similar to {exclude}" if exclude else "search",
            len(keys),
            len(candidates),
            (done - started) * 1000,
            (embedded - started) * 1000,
            (read - embedded) * 1000,
            (done - read) * 1000,
        )
        return Results(hits, len(candidates))
