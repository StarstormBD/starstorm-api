from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, Field


class Structure(StrEnum):
    """The five probabilistic structures, in the order the Accuracy page shows them."""

    hll = "hll"
    cms_top10 = "cms_top10"
    cms_star_farm = "cms_star_farm"
    bloom = "bloom"
    lsh = "lsh"


class Cost(BaseModel):
    memoryBytes: int | None = None
    timeMs: int | None = None


class EvalRun(BaseModel):
    """One structure at one setting, compared with the exact answer."""

    id: str = Field(alias="_id")
    params: dict[str, float] = {}
    metric: str | None = Field(
        default=None,
        description="What `error` measures: relative_error, count_error and false_positive_rate are better "
        "low; top10_overlap and recall_at_10 are better high.",
    )
    error: float | None = None
    extraMetrics: dict[str, float] = {}
    approx: Cost | None = None
    exact: Cost | None = None
    dataset: str | None = None
    runAt: datetime | None = None


class StructureRuns(BaseModel):
    structure: Structure
    runs: list[EvalRun] = Field(description="Smallest approximate memory first. Empty when none is recorded.")


class Evaluation(BaseModel):
    items: list[StructureRuns] = Field(description="Every structure, also those without a recorded run.")
