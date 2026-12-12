from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.settings import Settings
from app.main import create_app
from tests.fakes import FakeDatabase


@pytest.fixture
def database() -> FakeDatabase:
    return FakeDatabase()


@pytest.fixture
def client(database: FakeDatabase, tmp_path: Path) -> Iterator[TestClient]:
    """The whole app over a fake database, with no embedding model."""
    app = create_app(Settings(_env_file=None, model_dir=tmp_path, mongo_uri="mongodb://localhost:1"))
    with TestClient(app, raise_server_exceptions=False) as client:
        app.state.database = database
        yield client
