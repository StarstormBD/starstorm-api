"""The exact second step: cosine similarity with every candidate, best first."""

from dataclasses import dataclass
from typing import Any

import numpy as np

from app.search.vectors import ordered_sum, usable_embedding

TOP = 10  # FR-014


@dataclass(frozen=True)
class Hit:
    repo: str
    score: float  # cosine similarity
    text_source: str  # what the repo's embedding was made from: readme or description


def rank(query: np.ndarray, candidates: list[dict[str, Any]]) -> list[Hit]:
    """The `TOP` candidates closest to `query`, highest score first, exactly equal scores by name, A to Z.

    There is no minimum score. A candidate with a damaged embedding is left out.
    """
    usable = []
    for candidate in candidates:
        embedding = usable_embedding(candidate.get("embedding"))
        if embedding is not None and isinstance(candidate.get("textSource"), str):
            usable.append((candidate, embedding))
    if not usable:
        return []

    embeddings = np.stack([embedding for _, embedding in usable])
    dots = ordered_sum(embeddings * query, axis=1)
    lengths = np.sqrt(ordered_sum(embeddings * embeddings, axis=1))
    scores = dots / (np.sqrt(ordered_sum(query * query, axis=0)) * lengths)

    hits = [
        Hit(candidate["_id"], float(score), candidate["textSource"])
        for (candidate, _), score in zip(usable, scores, strict=True)
    ]
    return sorted(hits, key=lambda hit: (-hit.score, hit.repo))[:TOP]
