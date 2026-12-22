from pydantic import BaseModel, ConfigDict, Field


class ChatRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    question: str = Field(min_length=1, max_length=500)


class Source(BaseModel):
    section: str
    snippet: str


class ChatResponse(BaseModel):
    answer: str
    sources: list[Source]