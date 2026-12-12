"""What the routes ask FastAPI for. The objects are created once, at startup (app/main.py)."""

from typing import Annotated

from fastapi import Depends, Request

from app.core.mongo import ReadOnlyDatabase
from app.core.settings import Settings
from app.search.engine import SearchEngine


def get_database(request: Request) -> ReadOnlyDatabase:
    return request.app.state.database


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_search_engine(request: Request) -> SearchEngine:
    return request.app.state.search_engine


DatabaseDep = Annotated[ReadOnlyDatabase, Depends(get_database)]
SettingsDep = Annotated[Settings, Depends(get_app_settings)]
SearchEngineDep = Annotated[SearchEngine, Depends(get_search_engine)]
