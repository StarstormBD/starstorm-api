"""Compares this API's search with the Scala reference on the same database (contracts.md, "Search").

    uv run python -m scripts.search_parity

Runs the 20 written queries and 20 similar-repo lookups through app/search and through the pipeline's own
`SearchMain`, and compares query embeddings, band keys and top 10s. Prints a summary for the report and ends
with an error if anything differs that the contracts don't allow.

Needs Java 17 or newer, the pipeline's built jar (`sbt enricher/assembly`), the embedding model, and a
MongoDB with searchable repos (MONGO_URI and MONGO_DATABASE, as for the API). It only reads, from MongoDB
and from the starstorm-pipeline folder.
"""

import argparse
import json
import logging
import os
import re
import struct
import subprocess
import sys
import tempfile
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import BinaryIO

import numpy as np

from app.core.mongo import ReadOnlyDatabase, create_client
from app.core.settings import get_settings
from app.repositories.repos import ReposRepository
from app.repositories.search import SearchRepository
from app.search.engine import SearchEngine
from app.search.ranker import Hit
from app.search.vectors import usable_embedding
from app.services.search import LABELS

LOOKUPS = 20
MIN_COSINE = 0.9999  # between the two embeddings of one query
PRINTED = 0.00005  # SearchMain prints scores with 4 decimals
SAME_SCORE = 1e-6  # closer than this, the two sides may rank two repos the other way round

# SearchMain prints one result per line:  1. owner/name  0.5570  description only
RESULT = re.compile(r"^\s*(\d+)\. (\S+)\s+(-?\d\.\d{4})  (.+)$")


@dataclass
class Report:
    lookups: int = 0
    same: int = 0
    reordered: int = 0  # only among scores equal to six decimals
    problems: list[str] = field(default_factory=list)


class Scala:
    """The pipeline's enricher jar, run from the command line."""

    def __init__(self, pipeline: Path, model_dir: Path, mongo_uri: str, mongo_database: str) -> None:
        self._pipeline = pipeline
        self._jar = pipeline / "modules/enricher/target/scala-2.12/enricher.jar"
        if not self._jar.is_file():
            sys.exit(f"{self._jar} isn't built: run `sbt enricher/assembly` in {pipeline}")
        self._env = os.environ | {
            "MONGO_URI": mongo_uri,
            "MONGO_DATABASE": mongo_database,
            "STARSTORM_MODEL_DIR": str(model_dir.resolve()),
        }

    def _run(self, main: str, *arguments: str) -> str:
        command = ["java", "-Dfile.encoding=UTF-8", "-Dstdout.encoding=UTF-8", "-cp", str(self._jar)]
        done = subprocess.run(
            [*command, f"starstorm.enricher.similar.{main}", *arguments],
            cwd=self._pipeline,
            env=self._env,
            capture_output=True,
            encoding="utf-8",
        )
        if done.returncode != 0:
            sys.exit(f"{main} {' '.join(arguments)} failed:\n{done.stdout}\n{done.stderr[-2000:]}")
        return done.stdout

    def lookup(self, command: str, argument: str) -> list[tuple[str, float, str]]:
        """The results of one SearchMain run: repo, score with 4 decimals, label."""
        lines = map(RESULT.match, self._run("SearchMain", command, argument).splitlines())
        return [(line[2], float(line[3]), line[4].strip()) for line in lines if line]

    def embed(self, queries_file: Path) -> dict[str, np.ndarray]:
        """The Scala embedding of every written query. EmbedCorpus embeds them next to a corpus, so it is
        given one of a single made-up repo."""
        with tempfile.TemporaryDirectory() as folder:
            corpus = Path(folder) / "corpus.jsonl"
            header = {"kind": "starstorm-lsh-corpus", "version": 1, "count": 1}
            row = {"order": 0, "repo": "parity/check", "description": "parity check"}
            corpus.write_text(f"{json.dumps(header)}\n{json.dumps(row)}\n", encoding="utf-8")
            self._run(
                "EmbedCorpus", "embed", "--limit=1",
                f"--corpus={corpus}", f"--queries={queries_file.resolve()}", f"--out-dir={folder}",
            )  # fmt: skip
            with (Path(folder) / "queries.bin").open("rb") as file:
                return dict(read_embeddings(file))


def read_embeddings(file: BinaryIO) -> Iterator[tuple[str, np.ndarray]]:
    """Reads an `EmbeddingFile` (EmbedCorpus.scala), written with Java's DataOutputStream: big-endian."""

    def integer() -> int:
        return struct.unpack(">i", file.read(4))[0]

    def text() -> str:
        (length,) = struct.unpack(">H", file.read(2))
        return file.read(length).decode("utf-8")

    magic, version, kind = text(), integer(), text()
    if (magic, version, kind) != ("starstorm-lsh-embeddings", 1, "queries"):
        sys.exit(f"Not a query embedding file: {magic} {version} {kind}")
    count, dimensions = integer(), integer()
    text(), text()  # the corpus's checksum and the model's name
    for _ in range(count):
        query = text()
        yield query, np.frombuffer(file.read(8 * dimensions), ">f8").astype(np.float64)


def compare(report: Report, name: str, python: list[Hit], scala: list[tuple[str, float, str]]) -> None:
    report.lookups += 1
    if len(python) != len(scala):
        report.problems.append(f"{name}: {len(python)} results, Scala {len(scala)}")
        return

    score_of = {hit.repo: hit.score for hit in python}
    for repo, score, label in scala:
        mine = next((hit for hit in python if hit.repo == repo), None)
        if mine is None:
            continue  # reported below, unless it ties with the last place
        if abs(mine.score - score) > PRINTED + SAME_SCORE:
            report.problems.append(f"{name}: {repo} scores {mine.score:.6f}, Scala {score}")
        if LABELS.get(mine.text_source) != label:
            report.problems.append(f"{name}: {repo} is labelled {mine.text_source}, Scala {label}")

    if [hit.repo for hit in python] == [repo for repo, _, _ in scala]:
        report.same += 1
        return
    # A different order is allowed only between repos whose scores differ in the last digits. A repo that only
    # Scala has can tie with the last place; its score is known to 4 decimals.
    for place, (hit, (repo, score, _)) in enumerate(zip(python, scala, strict=True), start=1):
        known, margin = (score_of[repo], SAME_SCORE) if repo in score_of else (score, PRINTED + SAME_SCORE)
        if hit.repo != repo and abs(hit.score - known) > margin:
            report.problems.append(f"{name}: place {place} is {hit.repo}, Scala {repo}")
            return
    report.reordered += 1


def sample_repos(database: ReadOnlyDatabase) -> list[str]:
    """20 searchable repos, the same on every run: half from a README, half from a description only."""
    repos = []
    for source in ("readme", "description"):
        names = [r["_id"] for r in database["repos"].find({"textSource": source}, {"_id": 1}).sort("_id", 1)]
        wanted = min(LOOKUPS // 2, len(names))
        repos += [names[index * len(names) // wanted] for index in range(wanted)]
    return repos


def main() -> None:
    parser = argparse.ArgumentParser(description="Compare the API's search with the Scala SearchMain.")
    parser.add_argument("--pipeline", type=Path, default=Path("../starstorm-pipeline"))
    pipeline = parser.parse_args().pipeline.resolve()
    logging.basicConfig(level=logging.WARNING)
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]

    settings = get_settings()
    database = ReadOnlyDatabase(create_client(settings)[settings.mongo_database])
    engine = SearchEngine(SearchRepository(database), settings.model_dir)
    scala = Scala(pipeline, settings.model_dir, settings.mongo_uri, settings.mongo_database)
    queries_file = pipeline / "modules/batch/src/main/resources/lsh/search-queries.txt"
    lines = queries_file.read_text(encoding="utf-8").splitlines()
    queries = [line.strip() for line in lines if line.strip() and not line.startswith("#")]

    print(f"Embedding {len(queries)} queries in Scala and Python ...", flush=True)
    theirs = scala.embed(queries_file)
    cosines, largest, flipped, keys = [], 0.0, 0, 0
    for query in queries:
        mine, other = engine.embedder().embed(query), theirs[query]
        cosines.append(float(mine @ other / (np.linalg.norm(mine) * np.linalg.norm(other))))
        largest = max(largest, float(np.abs(mine - other).max()))
        pairs = list(zip(engine.index().band_keys(mine), engine.index().band_keys(other), strict=True))
        flipped += sum(a != b for a, b in pairs)
        keys += len(pairs)

    search, similar = Report(), Report()
    for number, query in enumerate(queries, start=1):
        print(f"Search {number}/{len(queries)}: {query}", flush=True)
        compare(search, f'"{query}"', engine.search(query).hits, scala.lookup("search", query))
    repos = sample_repos(database)
    for number, repo in enumerate(repos, start=1):
        print(f"Similar {number}/{len(repos)}: {repo}", flush=True)
        embedding = usable_embedding(ReposRepository(database).embedding(repo)["embedding"])
        compare(similar, repo, engine.similar_to(repo, embedding).hits, scala.lookup("similar", repo))

    problems = search.problems + similar.problems
    if min(cosines) < MIN_COSINE:
        problems.append(f"query embeddings: lowest cosine {min(cosines):.9f}, expected at least {MIN_COSINE}")

    def top10s(report: Report) -> str:
        return f"{report.same} of {report.lookups} identical, {report.reordered} with ties in another order"

    print(
        f"\nSearch parity, Python API against Scala SearchMain ({engine.index().bands} bands × "
        f"{engine.index().rows_per_band} bits)\n\n"
        "| Check | Result |\n|---|---|\n"
        f"| Query embeddings, {len(queries)} queries | lowest cosine {min(cosines):.12f}, "
        f"largest difference in one number {largest:.1e} |\n"
        f"| Band keys of those queries | {flipped} of {keys} differ |\n"
        f"| Free-text top 10s | {top10s(search)} |\n"
        f"| Similar-repo top 10s | {top10s(similar)} |\n"
        f"| Unexplained differences | {len(problems)} |"
    )
    if problems:
        sys.exit("\n" + "\n".join(problems))


if __name__ == "__main__":
    main()
