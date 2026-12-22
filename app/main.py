from fastapi import FastAPI
from fastapi.responses import FileResponse

from app.api.routes import router

app = FastAPI(title="Chat with my Resume")
app.include_router(router)


@app.get("/")
def home():
    return FileResponse("public/index.html")


@app.get("/style.css")
def styles():
    return FileResponse("public/style.css")


@app.get("/script.js")
def script():
    return FileResponse("public/script.js")


@app.get("/resume_public.pdf")
def resume():
    return FileResponse("public/resume_public.pdf")