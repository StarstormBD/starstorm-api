"""The results of the pipeline's batch jobs, for the Insights and Accuracy pages."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query

from app.api.dependencies import DatabaseDep
from app.repositories.batch import EvalRunsRepository, InsightsRepository
from app.schemas.eval import Evaluation, Structure
from app.schemas.insights import DayInsights, InsightDays
from app.services.eval import get_evaluation
from app.services.insights import get_days, get_insights

router = APIRouter(tags=["batch results"])


@router.get("/insights/days")
def insight_days(database: DatabaseDep) -> InsightDays:
    """The days that have insights, newest first."""
    return get_days(InsightsRepository(database))


@router.get("/insights", response_model_exclude_unset=True)
def insights(
    database: DatabaseDep,
    day: Annotated[date | None, Query(description="E.g. 2025-03-12. Default: the newest day.")] = None,
) -> DayInsights:
    """One day's peak hours, trend durations, categories and lead over GitHub Trending."""
    return get_insights(InsightsRepository(database), day)


@router.get("/eval", response_model_exclude_unset=True)
def evaluation(
    database: DatabaseDep,
    structure: Structure | None = None,
    dataset: Annotated[str | None, Query(description="The day measured on, e.g. 2025-03-12.")] = None,
) -> Evaluation:
    """Every probabilistic structure's accuracy runs: error, memory and time against the exact answer."""
    return get_evaluation(EvalRunsRepository(database), structure, dataset)
