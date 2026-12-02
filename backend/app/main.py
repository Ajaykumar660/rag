import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

from app.config import get_settings
from app.database.sqlite import get_db
from app.rag.vector_store import get_vector_store
from app.routes import chat, dashboard, documents, health


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    settings.chroma_path.mkdir(parents=True, exist_ok=True)
    get_db().init_db()
    get_vector_store()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="DocuMind AI API",
        description="Universal RAG Document Assistant powered by FastAPI, ChromaDB, and Google Gemini.",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(dashboard.router)
    app.include_router(documents.router)
    app.include_router(chat.router)

    @app.get("/")
    def root():
        return {"service": "DocuMind AI API", "docs": "/docs", "health": "/api/health"}

    return app


app = create_app()
