from pydantic import BaseModel, Field


class Health(BaseModel):
    mongo: bool = Field(description="MongoDB answers. When it doesn't, /health is a 503 instead.")
    status: bool = Field(description="The producer has written its `status` document.")
    lshConfig: bool = Field(description="The enricher has written `lsh_config`.")
    model: bool = Field(description="The embedding model's files are in MODEL_DIR.")
    search: bool = Field(description="Search can run: it needs both `lsh_config` and the model.")
