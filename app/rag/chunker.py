from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

HEADINGS = ("PROFESSIONAL SUMMARY", "EXPERIENCE", "PROJECTS",
            "TECHNICAL SKILLS", "EDUCATION")
ROLES = ("Python Backend Developer at", "Associate at")


def split_resume(doc: Document) -> list[Document]:
    sections = [("Contact", [])]
    for line in doc.page_content.splitlines():
        line = line.strip()
        if line in HEADINGS or line.startswith(ROLES):
            sections.append((line, []))
        elif line:
            sections[-1][1].append(line)

    splitter = RecursiveCharacterTextSplitter(chunk_size=800, chunk_overlap=100)
    chunks = []
    for title, lines in sections:
        for piece in splitter.split_text("\n".join(lines)):
            chunks.append(Document(
                page_content=f"{title}\n{piece}",
                metadata={**doc.metadata, "section": title},
            ))
    return chunks