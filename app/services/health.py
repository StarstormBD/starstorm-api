from pathlib import Path

from app.core.mongo import ReadOnlyDatabase
from app.repositories.lsh_config import LshConfigRepository
from app.repositories.status import StatusRepository
from app.schemas.health import Health

MODEL_FILES = ("model.onnx", "tokenizer.json")


def check_health(database: ReadOnlyDatabase, model_dir: Path) -> Health:
    """What works right now. Raises a PyMongoError when MongoDB is down, which becomes a 503."""
    database.ping()
    lsh_config = LshConfigRepository(database).exists()
    model = all((model_dir / name).is_file() for name in MODEL_FILES)
    return Health(
        mongo=True,
        status=StatusRepository(database).get() is not None,
        lshConfig=lsh_config,
        model=model,
        search=lsh_config and model,
    )
