from app.rag.chunker import split_resume
from app.rag.loader import load_resume
from app.rag.vectorstore import get_vectorstore, save_chunks

chunks = split_resume(load_resume())
save_chunks(chunks)
print(f"Saved {len(chunks)} chunks")

for doc in get_vectorstore().similarity_search("Which databases do you know?", k=3):
    print("-", doc.metadata["section"])