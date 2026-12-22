import logging

from fastapi import APIRouter, HTTPException

from app.rag.qa import answer
from app.schemas import ChatRequest, ChatResponse, Source

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/health")
def health():
    return {"status": "ok"}


@router.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    try:
        reply, docs = answer(request.question)
    except Exception:
        logger.exception("Chat failed")
        raise HTTPException(503, "The assistant is busy. Please try again.")

    sources = [
        Source(section=d.metadata["section"], snippet=d.page_content[:200])
        for d in docs
    ]
    return ChatResponse(answer=reply, sources=sources)