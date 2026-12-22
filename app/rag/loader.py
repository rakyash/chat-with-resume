from langchain_core.documents import Document
from pypdf import PdfReader

from app.config import get_settings


def load_resume() -> Document:
    path = get_settings().resume_path
    reader = PdfReader(path)
    text = "\n".join(page.extract_text() for page in reader.pages).strip()

    if not text:
        raise ValueError(f"No text found in {path}")

    return Document(page_content=text, metadata={"source": "resume"})