from fastapi import APIRouter

from app.api.dependencies import DatabaseDep
from app.repositories.alerts import AlertsRepository
from app.repositories.repos import ReposRepository
from app.schemas.repos import Repo
from app.services.repos import get_repo

router = APIRouter(prefix="/repos", tags=["repos"])


@router.get("/{owner}/{name}", response_model_exclude_unset=True)
def repo(owner: str, name: str, database: DatabaseDep) -> Repo:
    """One repo: description, README, baseline, attention history and alerts. 404 `repo_not_found`."""
    return get_repo(ReposRepository(database), AlertsRepository(database), f"{owner}/{name}")
