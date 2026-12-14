"""The map of meaning: every searchable repo placed on a plane so that similar READMEs land close together.

How it is made, from what MongoDB already holds (nothing is written):

1. Which repos. Every repo Q1 saw (it got a star or a fork) that has an embedding, plus a sample of the
   description-only new repos. The sample is taken by LSH bucket: the repos whose band-0 key is one of the
   first few keys, so it is stable from one minute to the next and read through the `lshBands` index.
2. Where. Principal component analysis of their 384-number embeddings: the two directions in which the
   embeddings differ most become x and y.
3. Districts. k-means on the embeddings themselves (cosine), each district named by the words its repos'
   descriptions use more than the others do.

A query is placed with the same projection, and its route is the real search: band keys, the candidates
that share one, exact cosine, top 10 (app/search/engine.py).
"""

import logging
import re
import time
from collections import Counter
from dataclasses import dataclass
from threading import Lock, Thread
from typing import Any

import numpy as np

from app.core.mongo import ReadOnlyDatabase
from app.search.raw_embeddings import read_candidate
from app.search.vectors import usable_embedding

log = logging.getLogger(__name__)

TARGET_SAMPLE = 3_500  # description-only repos on the map
DISTRICTS = 9
REFRESH_SECONDS = 90
BUCKET_ORDER = [f"0-{(index * 97) % 256:08b}" for index in range(256)]  # a fixed spread of band-0 keys

STOP_WORDS = set(
    [
        "a",
        "an",
        "the",
        "and",
        "or",
        "of",
        "to",
        "in",
        "for",
        "on",
        "with",
        "by",
        "from",
        "is",
        "are",
        "be",
        "this",
        "that",
        "it",
        "its",
        "as",
        "at",
        "your",
        "you",
        "my",
        "our",
        "we",
        "i",
        "using",
        "use",
        "used",
        "based",
        "simple",
        "project",
        "repository",
        "repo",
        "code",
        "app",
        "application",
        "new",
        "first",
        "test",
        "example",
        "some",
        "via",
        "into",
        "not",
        "can",
        "will",
        "all",
        "more",
        "one",
        "two",
        "how",
        "what",
        "which",
        "about",
        "also",
        "just",
        "than",
        "other",
    ]
)


@dataclass(frozen=True)
class Point:
    repo: str
    x: float
    y: float
    district: int
    attention: int | None  # peak attention in one window, for repos Q1 saw
    stars: int | None
    text_source: str | None


@dataclass(frozen=True)
class District:
    id: int
    label: str
    x: float
    y: float
    size: int


@dataclass(frozen=True)
class Layout:
    points: list[Point]
    districts: list[District]
    embedded: int
    mean: np.ndarray
    axes: np.ndarray  # 2 × 384
    scale: np.ndarray  # 2 numbers: divide by these to land in about -1..1
    built_at: float

    def place(self, vectors: np.ndarray) -> np.ndarray:
        """Where on this map the given embeddings land, n × 2."""
        return ((vectors - self.mean) @ self.axes.T) / self.scale


class GalaxyMap:
    def __init__(self, database: ReadOnlyDatabase) -> None:
        self._repos = database["repos"]
        self._build_lock = Lock()  # one build at a time
        self._state_lock = Lock()
        self._refreshing = False
        self._layout: Layout | None = None

    def warm(self) -> None:
        """Start the first build in the background, so the first visitor doesn't wait for it."""
        self._refresh_in_background()

    def layout(self) -> Layout | None:
        """The current map. A stale one is still served while a new one is built in the background, at most
        every REFRESH_SECONDS; only the first build is waited for. None while fewer than 20 repos have one."""
        current = self._layout
        if current is None:
            self._rebuild(quiet=False)  # nothing to show yet: wait; a MongoDB error answers 503
            return self._layout
        if time.monotonic() - current.built_at > REFRESH_SECONDS:
            self._refresh_in_background()
        return current

    def _refresh_in_background(self) -> None:
        with self._state_lock:
            if self._refreshing:
                return
            self._refreshing = True
        Thread(target=self._rebuild, name="meaning-map", daemon=True).start()

    def _rebuild(self, quiet: bool = True) -> None:
        try:
            with self._build_lock:
                current = self._layout
                if current is not None and time.monotonic() - current.built_at <= REFRESH_SECONDS:
                    return  # another request built it while this one waited
                started = time.perf_counter()
                layout = self._build()
                if layout is not None:
                    self._layout = layout
                    log.info(
                        "Map of meaning: %d repos placed of %d embedded, %.0f ms",
                        len(layout.points),
                        layout.embedded,
                        (time.perf_counter() - started) * 1000,
                    )
        except Exception:
            if not quiet:
                raise
            log.exception(
                "Map of meaning: build failed; the old map stays"
            )  # tried again on the next request
        finally:
            with self._state_lock:
                self._refreshing = False

    def _build(self) -> Layout | None:
        embedded = self._repos.count_documents({"lshBands": {"$exists": True}})
        if embedded < 20:
            return None
        share = min(256, max(4, int(np.ceil(256 * TARGET_SAMPLE / embedded))))
        query = {
            "$or": [
                {"totalStars": {"$exists": True}, "lshBands": {"$exists": True}},
                {"lshBands": {"$in": BUCKET_ORDER[:share]}},
            ]
        }
        vectors, names, sources = [], [], []
        for raw in self._repos.find_raw(query, {"embedding": 1, "textSource": 1}):
            candidate = read_candidate(raw)
            embedding = usable_embedding(candidate.get("embedding"))
            if embedding is not None:
                vectors.append(embedding)
                names.append(candidate["_id"])
                sources.append(candidate.get("textSource"))
        if len(vectors) < 20:
            return None

        details = {
            document["_id"]: document
            for document in self._repos.find(
                {"_id": {"$in": names}}, {"peakAttention": 1, "totalStars": 1, "description": 1}
            )
        }
        matrix = np.stack(vectors)
        mean = matrix.mean(axis=0)
        centred = matrix - mean
        _, _, rows = np.linalg.svd(centred, full_matrices=False)
        axes = rows[:2]
        for index in range(2):  # the sign of a component is arbitrary: fix it, so the map doesn't flip
            if axes[index][np.argmax(np.abs(axes[index]))] < 0:
                axes[index] = -axes[index]
        flat = centred @ axes.T
        scale = np.maximum(np.percentile(np.abs(flat), 98, axis=0), 1e-9)
        placed = flat / scale

        labels = _districts(matrix, min(DISTRICTS, len(vectors) // 10 or 1))
        texts = [str(details.get(name, {}).get("description") or "") for name in names]
        districts = []
        for district in range(int(labels.max()) + 1):
            members = np.flatnonzero(labels == district)
            if len(members):
                centre = np.median(placed[members], axis=0)
                label = _name(texts, members, labels)
                districts.append(District(district, label, float(centre[0]), float(centre[1]), len(members)))

        points = []
        for index, name in enumerate(names):
            found = details.get(name, {})
            points.append(
                Point(
                    repo=name,
                    x=round(float(np.clip(placed[index, 0], -1.4, 1.4)), 4),
                    y=round(float(np.clip(placed[index, 1], -1.4, 1.4)), 4),
                    district=int(labels[index]),
                    attention=found.get("peakAttention"),
                    stars=found.get("totalStars"),
                    text_source=sources[index],
                )
            )
        return Layout(points, districts, embedded, mean, axes, scale, time.monotonic())


def _districts(matrix: np.ndarray, count: int, rounds: int = 12) -> np.ndarray:
    """Spherical k-means: the embeddings have length 1, so the dot product is the cosine. Deterministic."""
    seeds = np.linspace(0, len(matrix) - 1, count).astype(int)
    centres = matrix[seeds].copy()
    labels = np.zeros(len(matrix), dtype=int)
    for _ in range(rounds):
        labels = np.argmax(matrix @ centres.T, axis=1)
        for district in range(count):
            members = matrix[labels == district]
            if len(members):
                centre = members.sum(axis=0)
                centres[district] = centre / max(np.linalg.norm(centre), 1e-9)
    return labels


WORD = re.compile(r"[a-z][a-z0-9+#.-]{2,}")


def _name(texts: list[str], members: np.ndarray, labels: np.ndarray) -> str:
    """The two words this district's descriptions use most, more than the whole map does."""
    inside, everywhere = Counter(), Counter()
    for index, text in enumerate(texts):
        words = {word.strip(".-") for word in WORD.findall(text.lower())} - STOP_WORDS
        everywhere.update(words)
        if labels[index] == labels[members[0]]:
            inside.update(words)
    if not inside:
        return "unnamed"
    total_inside, total = max(len(members), 1), max(len(texts), 1)
    scored = sorted(
        ((count / total_inside) / ((everywhere[word] + 1) / total) * np.log1p(count), word)
        for word, count in inside.items()
        if count >= 2 and len(word) > 2
    )
    best = [word for _, word in reversed(scored[-2:])]
    return " · ".join(best) if best else "unnamed"


def route_points(layout: Layout, query: np.ndarray, candidates: list[dict[str, Any]]) -> tuple:
    """Where the query and each usable candidate land on the map."""
    usable = [(c["_id"], usable_embedding(c.get("embedding"))) for c in candidates]
    usable = [(name, vector) for name, vector in usable if vector is not None]
    query_xy = layout.place(query[None, :])[0]
    if not usable:
        return query_xy, []
    placed = layout.place(np.stack([vector for _, vector in usable]))
    return query_xy, [(name, float(x), float(y)) for (name, _), (x, y) in zip(usable, placed, strict=True)]
