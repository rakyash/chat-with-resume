from langchain_core.documents import Document

from app.config import get_settings
from app.rag.vectorstore import get_vectorstore


def retrieve(question: str) -> list[Document]:
    return get_vectorstore().similarity_search(question, k=get_settings().top_k)