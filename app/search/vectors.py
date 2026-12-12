"""Vectors: what counts as a usable embedding, and sums that come out the same as in Scala."""

from typing import Any

import numpy as np

DIMENSIONS = 384  # all-MiniLM-L6-v2


def usable_embedding(stored: Any) -> np.ndarray | None:
    """The stored embedding as a float64 vector, or None unless it is 384 finite numbers, not all zero."""
    if not isinstance(stored, list | np.ndarray) or len(stored) != DIMENSIONS:
        return None
    vector = np.asarray(stored)
    if vector.ndim != 1 or vector.dtype.kind not in "fi":  # something in it isn't a number
        return None
    vector = vector.astype(np.float64)
    return vector if np.isfinite(vector).all() and vector.any() else None


def is_searchable(repo: dict[str, Any]) -> bool:
    """The enricher writes `embedding` and `textSource` together: without either, a repo isn't searchable."""
    return isinstance(repo.get("textSource"), str) and usable_embedding(repo.get("embedding")) is not None


def ordered_sum(values: np.ndarray, axis: int) -> np.ndarray:
    """Adds the values one after the other, like the Scala code's loops.

    numpy's own sum and dot products add in another order, which can change the last digits of a result.
    That matters twice: a band key's bit is the sign of a dot product, and repos with the same text have
    the same embedding and must get exactly the same score, so that they are ranked by name.
    """
    return np.take(np.add.accumulate(values, axis=axis), -1, axis=axis)
