"""Settings, read from environment variables (or a local .env file). None of them is a secret."""

from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mongo_uri: str = "mongodb://localhost:27017"
    mongo_database: str = "starstorm"
    # The folder with model.onnx and tokenizer.json, the same files the enricher uses.
    model_dir: Path = Path("data/models/all-MiniLM-L6-v2")
    # How often the live poller looks for changes in MongoDB.
    sse_poll_seconds: float = Field(default=2.0, gt=0)
    # The web app's origins, comma-separated.
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
