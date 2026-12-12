from pathlib import Path
from typing import Any

import bson
import numpy as np
import pytest

from app.core.mongo import ReadOnlyCollection
from app.repositories.search import SearchRepository
from app.search import engine as engine_module
from app.search.embedder import mean_pool, trim
from app.search.engine import SearchEngine, SearchUnavailableError
from app.search.lsh import LshIndex
from app.search.ranker import rank
from app.search.raw_embeddings import read_candidate
from tests.fakes import FakeDatabase


def vector(*start: float) -> list[float]:
    """384 numbers: the given ones, then zeros."""
    return [*map(float, start), *[0.0] * (384 - len(start))]


def lsh_config(bands: int, rows: int) -> dict[str, Any]:
    """Hyperplane i is the i-th axis, so bit i says whether number i of the embedding is ≥ 0."""
    planes = np.eye(bands * rows, 384).tolist()
    return {"_id": "lsh", "seed": 1, "dim": 384, "bands": bands, "rowsPerBand": rows, "hyperplanes": planes}


def repo(name: str, embedding: Any, source: Any = "description", bands: Any = ("0-11",)) -> dict[str, Any]:
    return {"_id": name, "embedding": embedding, "textSource": source, "lshBands": list(bands)}


class TestBandKeys:
    def test_bits_follow_the_hyperplanes_in_order_and_zero_counts_as_one(self) -> None:
        index = LshIndex.from_document(lsh_config(bands=2, rows=3))
        assert index.band_keys(np.array(vector(1, -1, 0, -1, -1, 5))) == ["0-101", "1-001"]

    def test_the_layout_comes_from_the_document(self) -> None:
        keys = LshIndex.from_document(lsh_config(bands=21, rows=6)).band_keys(np.ones(384))
        assert (len(keys), keys[20]) == (21, "20-111111")

    @pytest.mark.parametrize(
        "broken", [{"bands": 17}, {"rowsPerBand": 0}, {"hyperplanes": [[1.0]]}, {"hyperplanes": None}]
    )
    def test_a_malformed_document_is_refused(self, broken: dict[str, Any]) -> None:
        with pytest.raises(ValueError, match="malformed lsh_config"):
            LshIndex.from_document(lsh_config(bands=16, rows=8) | broken)


class TestRanking:
    def test_best_first_at_most_ten(self) -> None:
        found = rank(np.array(vector(1, 0)), [repo(f"a/{i:02}", vector(1, i)) for i in range(12)])
        assert [hit.repo for hit in found] == [f"a/{i:02}" for i in range(10)]
        assert found[0].score == 1.0
        assert found[1].score == pytest.approx(1 / np.sqrt(2))

    def test_repos_with_the_same_text_are_ranked_by_name_wherever_they_come_from(self) -> None:
        rng = np.random.default_rng(1)
        query, same = rng.normal(size=384), rng.normal(size=384).tolist()
        others = [repo(f"x/{i}", rng.normal(size=384).tolist()) for i in range(40)]
        for position in range(9):  # numpy's own matrix product can differ with the row's position
            candidates = others[:position] + [repo("b/same", same)] + others + [repo("a/same", same)]
            scores = {hit.repo: hit.score for hit in rank(query, candidates[-1:] + candidates[:-1])}
            both = rank(query, [c for c in candidates if c["_id"].endswith("same")])
            assert [hit.repo for hit in both] == ["a/same", "b/same"]
            assert both[0].score == both[1].score
            assert scores.get("a/same") == scores.get("b/same")

    def test_damaged_candidates_are_left_out(self) -> None:
        nan = vector(1)
        nan[5] = float("nan")
        found = rank(
            np.array(vector(1)),
            [
                repo("a/ok", vector(1)),
                repo("a/short", [1.0]),
                repo("a/nan", nan),
                repo("a/zero", vector(0)),
                repo("a/nothing", None),
                repo("a/no-source", vector(1), source=None),
            ],
        )
        assert [hit.repo for hit in found] == ["a/ok"]


class TestRawEmbeddings:
    def read(self, document: dict[str, Any]) -> dict[str, Any]:
        return read_candidate(bson.encode(document))

    def test_reads_the_same_numbers_as_pymongo(self) -> None:
        numbers = np.random.default_rng(2).normal(size=384).tolist()
        for fields in (("_id", "embedding", "textSource"), ("_id", "textSource", "embedding")):
            document = {"_id": "é/ü", "embedding": numbers, "textSource": "readme"}
            read = self.read({field: document[field] for field in fields})
            assert read["embedding"].tolist() == numbers
            assert (read["_id"], read["textSource"]) == ("é/ü", "readme")

    @pytest.mark.parametrize("embedding", [None, [1.0], vector(1)[:-1] + [1], vector(1)[:-1] + ["1.0"], "x"])
    def test_anything_else_is_decoded_as_it_is(self, embedding: Any) -> None:
        document = {"_id": "a/b", "embedding": embedding, "textSource": "readme"}
        assert self.read(document) == document

    def test_a_missing_field_stays_missing(self) -> None:
        assert self.read({"_id": "a/b", "embedding": vector(1)})["textSource"] is None
        assert self.read({"_id": "a/b"}) == {"_id": "a/b"}


class TestEmbedding:
    def test_trims_only_what_scala_trims(self) -> None:
        assert trim(" \t\n\x00 hello \r\n") == "hello"
        assert trim("\u00a0hello\u2003") == "\u00a0hello\u2003"

    def test_pools_only_the_tokens_the_mask_keeps_and_has_length_one(self) -> None:
        hidden = np.array([[3.0, 0.0], [3.0, 8.0], [100.0, 100.0]], dtype=np.float32)
        assert mean_pool(hidden, np.array([1, 1, 0])).tolist() == [0.6, 0.8]


class StubEmbedder:
    def __init__(self, _: Path) -> None: ...

    def embed(self, text: str) -> np.ndarray:
        return np.array(vector(1, 1))


@pytest.fixture
def database() -> FakeDatabase:
    return FakeDatabase(
        lsh_config=[lsh_config(bands=1, rows=2)],
        repos=[
            repo("a/close", vector(1, 1)),
            repo("a/near", vector(1, 0.5), source="readme"),
            repo("a/other-band", vector(-1, 1), bands=["0-01"]),
            {"_id": "a/not-searchable"},
        ],
    )


class TestEngine:
    @pytest.fixture
    def engine(self, database: FakeDatabase, monkeypatch: pytest.MonkeyPatch) -> SearchEngine:
        monkeypatch.setattr(engine_module, "Embedder", StubEmbedder)
        monkeypatch.setattr(engine_module, "has_model", lambda _: True)
        return SearchEngine(SearchRepository(database), Path("model"))  # type: ignore[arg-type]

    def test_search_compares_only_repos_that_share_a_band_key(self, engine: SearchEngine) -> None:
        results = engine.search("anything")
        assert [(hit.repo, hit.text_source) for hit in results.hits] == [
            ("a/close", "description"),
            ("a/near", "readme"),
        ]
        assert results.candidates == 2

    def test_a_repo_is_never_similar_to_itself(self, engine: SearchEngine) -> None:
        results = engine.similar_to("a/close", np.array(vector(1, 1)))
        assert [hit.repo for hit in results.hits] == ["a/near"]

    def test_no_shared_band_key_is_an_empty_answer(
        self, engine: SearchEngine, database: FakeDatabase
    ) -> None:
        database.collections["repos"] = [repo("a/b", vector(1), bands=["0-00"])]
        assert (engine.search("anything").hits, engine.search("anything").candidates) == ([], 0)

    def test_without_lsh_config_search_is_unavailable_until_it_is_there(
        self, engine: SearchEngine, database: FakeDatabase
    ) -> None:
        config = database.collections.pop("lsh_config")
        with pytest.raises(SearchUnavailableError, match="no lsh_config"):
            engine.search("anything")
        database.collections["lsh_config"] = config
        assert engine.search("anything").candidates == 2

    def test_without_the_model_only_free_text_is_unavailable(
        self, database: FakeDatabase, tmp_path: Path
    ) -> None:
        engine = SearchEngine(SearchRepository(database), tmp_path)  # type: ignore[arg-type]
        with pytest.raises(SearchUnavailableError, match="model"):
            engine.search("anything")
        assert engine.similar_to("a/close", np.array(vector(1, 1))).candidates == 1


def test_the_database_hands_out_plain_bytes() -> None:
    """pymongo's raw documents can be a memoryview, which has none of the methods of bytes."""

    class Collection:
        def with_options(self, options: Any) -> "Collection":
            self.document_class = options.document_class
            return self

        def find(self, query: Any, projection: Any) -> list[Any]:
            return [self.document_class(memoryview(bson.encode({"_id": "a/b"})))]

    [raw] = ReadOnlyCollection(Collection()).find_raw({}, {})  # type: ignore[arg-type]
    assert isinstance(raw, bytes)
    assert read_candidate(raw) == {"_id": "a/b"}
