"""The parity script must notice a difference: a check that can't fail proves nothing."""

import io
import struct

import numpy as np
import pytest

from app.search.ranker import Hit
from scripts.search_parity import RESULT, Report, compare, read_embeddings

PYTHON = [Hit("a/one", 0.91234, "readme"), Hit("a/two", 0.8, "description"), Hit("a/three", 0.7, "readme")]
SCALA = [("a/one", 0.9123, "README"), ("a/two", 0.8, "description only"), ("a/three", 0.7, "README")]


def check(python: list[Hit], scala: list[tuple[str, float, str]]) -> Report:
    report = Report()
    compare(report, "query", python, scala)
    return report


def test_the_same_lists() -> None:
    assert check(PYTHON, SCALA) == Report(lookups=1, same=1)
    assert check([], []) == Report(lookups=1, same=1)


def test_equal_scores_may_change_places() -> None:
    tie = [Hit("a/one", 0.5, "readme"), Hit("a/two", 0.5 - 1e-9, "readme")]
    report = check(tie, [("a/two", 0.5, "README"), ("a/one", 0.5, "README")])
    assert (report.same, report.reordered, report.problems) == (0, 1, [])

    report = check([Hit("a/one", 0.5, "readme")], [("a/another", 0.5, "README")])
    assert (report.reordered, report.problems) == (1, []), "a tie for the last place"


@pytest.mark.parametrize(
    ("scala", "problem"),
    [
        ([SCALA[1], SCALA[0], SCALA[2]], "place 1 is a/one, Scala a/two"),
        ([*SCALA[:2], ("a/other", 0.6, "README")], "place 3 is a/three, Scala a/other"),
        ([("a/one", 0.9125, "README"), *SCALA[1:]], "a/one scores 0.912340, Scala 0.9125"),
        ([("a/one", 0.9123, "description only"), *SCALA[1:]], "a/one is labelled readme"),
        (SCALA[:2], "3 results, Scala 2"),
        ([], "3 results, Scala 0"),
    ],
)
def test_real_differences_are_reported(scala: list[tuple[str, float, str]], problem: str) -> None:
    [found] = check(PYTHON, scala).problems
    assert problem in found


def test_reads_what_searchmain_prints() -> None:
    line = " 1. IAmAlexander/readwise-mcp  0.5570  description only"
    assert RESULT.match(line).groups() == (  # type: ignore[union-attr]
        "1", "IAmAlexander/readwise-mcp", "0.5570", "description only"
    )  # fmt: skip
    assert RESULT.match('Top 10 for "a query":') is None


def test_reads_the_scala_embedding_file() -> None:
    def text(value: str) -> bytes:
        return struct.pack(">H", len(value.encode())) + value.encode()

    vector = np.arange(384, dtype=">f8")
    file = b"".join(
        [
            *(text("starstorm-lsh-embeddings"), struct.pack(">i", 1), text("queries")),
            *(struct.pack(">ii", 1, 384), text("sha"), text("model")),
            *(text("hello"), vector.tobytes()),
        ]
    )
    [(query, numbers)] = read_embeddings(io.BytesIO(file))
    assert query == "hello"
    assert numbers.tolist() == list(range(384))
