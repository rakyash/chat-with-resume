from langchain_core.documents import Document
from langchain_qdrant import QdrantVectorStore

from app.config import get_settings
from app.rag.embeddings import get_embeddings


def _options() -> dict:
    settings = get_settings()
    return {
        "url": settings.qdrant_url,
        "api_key": settings.qdrant_api_key.get_secret_value(),
        "collection_name": settings.qdrant_collection,
        "check_compatibility": False,  # library is older than the server
    }


def save_chunks(chunks: list[Document]) -> None:
    QdrantVectorStore.from_documents(
        chunks, get_embeddings(), force_recreate=True, **_options()
    )


def get_vectorstore() -> QdrantVectorStore:
    return QdrantVectorStore.from_existing_collection(
        embedding=get_embeddings(), **_options()
    )