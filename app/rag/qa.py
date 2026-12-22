from langchain_core.documents import Document
from langchain_core.output_parsers import StrOutputParser

from app.rag.llm import get_llm
from app.rag.prompts import QA_PROMPT
from app.rag.retriever import retrieve


def answer(question: str) -> tuple[str, list[Document]]:
    docs = retrieve(question)
    context = "\n\n".join(d.page_content for d in docs)
    chain = QA_PROMPT | get_llm() | StrOutputParser()
    reply = chain.invoke({"context": context, "question": question})
    return reply, docs