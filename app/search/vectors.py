"""What counts as a usable embedding (contracts.md, "Search", step 3)."""

from typing import Any

import numpy as np

DIMENSIONS = 384  # all-MiniLM-L6-v2


def usable_embedding(stored: Any) -> np.ndarray | None:
    """The stored embedding as a float64 vector, or None unless it is 384 finite numbers, not all zero."""
    if not isinstance(stored, list) or len(stored) != DIMENSIONS:
        return None
    vector = np.asarray(stored)
    if vector.ndim != 1 or vector.dtype.kind not in "fi":  # something in it isn't a number
        return None
    vector = vector.astype(np.float64)
    return vector if np.isfinite(vector).all() and vector.any() else None


def is_searchable(repo: dict[str, Any]) -> bool:
    """The enricher writes `embedding` and `textSource` together: without either, a repo isn't searchable."""
    return isinstance(repo.get("textSource"), str) and usable_embedding(repo.get("embedding")) is not None
