from fastapi import APIRouter

from app.api.dependencies import DatabaseDep, SettingsDep
from app.schemas.health import Health
from app.services.health import check_health

router = APIRouter(tags=["health"])


@router.get("/health")
def health(database: DatabaseDep, settings: SettingsDep) -> Health:
    """What works right now: a quick check before the demo. 503 when MongoDB is down."""
    return check_health(database, settings.model_dir)
