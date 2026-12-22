from fastapi import FastAPI

app = FastAPI(title="Chat with my Resume")


@app.get("/")
def home():
    return {"message": "Hello from my resume app"}


@app.get("/health")
def health():
    return {"status": "ok"}