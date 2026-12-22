from langchain_google_genai import ChatGoogleGenerativeAI

from app.config import get_settings


def get_llm() -> ChatGoogleGenerativeAI:
    settings = get_settings()
    return ChatGoogleGenerativeAI(
        model=settings.llm_model,
        google_api_key=settings.google_api_key,
        max_retries=2,
        timeout=30,
    )