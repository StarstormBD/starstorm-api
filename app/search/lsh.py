"""Band keys: which repos are worth comparing with a query (contracts.md, `lsh_config`)."""

from typing import Any

import numpy as np

from app.search.vectors import DIMENSIONS, ordered_sum


class LshIndex:
    """The random hyperplanes the enricher made the stored band keys with. Only ever read."""

    def __init__(self, hyperplanes: np.ndarray, bands: int, rows_per_band: int) -> None:
        self.bands = bands
        self.rows_per_band = rows_per_band
        self._hyperplanes = hyperplanes

    @classmethod
    def from_document(cls, document: dict[str, Any]) -> "LshIndex":
        """Raises ValueError for a document whose numbers don't fit together."""
        try:
            bands, rows_per_band = int(document["bands"]), int(document["rowsPerBand"])
            hyperplanes = np.asarray(document["hyperplanes"], dtype=np.float64)
        except (KeyError, TypeError, ValueError) as error:
            raise ValueError(f"malformed lsh_config: {error}") from error
        expected = (bands * rows_per_band, DIMENSIONS)
        if bands <= 0 or rows_per_band <= 0 or hyperplanes.shape != expected:
            raise ValueError(f"malformed lsh_config: {hyperplanes.shape} hyperplanes, expected {expected}")
        return cls(hyperplanes, bands, rows_per_band)

    def band_keys(self, embedding: np.ndarray) -> list[str]:
        """One key per band, e.g. "3-10110010": the band's number, then one bit per hyperplane.

        Band b uses hyperplanes b × rowsPerBand onward, in order. A bit says on which side of its hyperplane
        the embedding lies, so similar embeddings are likely to share at least one key.
        """
        sides = ordered_sum(self._hyperplanes * embedding, axis=1) >= 0
        bits = sides.reshape(self.bands, self.rows_per_band)
        return [f"{band}-{''.join('1' if bit else '0' for bit in row)}" for band, row in enumerate(bits)]
