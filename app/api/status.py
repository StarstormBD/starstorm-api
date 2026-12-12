from fastapi import APIRouter

from app.api.dependencies import DatabaseDep
from app.repositories.status import StatusRepository
from app.schemas.status import Status
from app.services.status import get_status

router = APIRouter(tags=["status"])


@router.get("/status", response_model_exclude_unset=True)
def status(database: DatabaseDep) -> Status:
    """The source badge: where the data comes from and the GitHub time reached.

    Read-only: the source and the replay speed are set in the pipeline's config, before it starts.
    """
    return get_status(StatusRepository(database))
