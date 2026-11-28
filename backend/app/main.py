"""FastAPI application entry point for the Bangladesh Labour Act, 2006 RAG Assistant."""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware

from app.rag_engine import RAGEngine
from app.schemas import ChatRequest, ChatResponse, HealthResponse

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


def _get_cors_origins() -> list[str]:
    """Parse allowed CORS origins from environment or use local frontend dev defaults."""
    raw = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
    )
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load the embedding model and Qdrant client once at startup, and clean up on exit."""
    engine = RAGEngine()
    await asyncio.to_thread(engine.load)
    app.state.rag_engine = engine
    try:
        yield
    finally:
        engine.close()


app = FastAPI(
    title="Bangladesh Labour Act, 2006 RAG API",
    description="Grounded legal and HR assistant powered by Qdrant, BGE-small-en-v1.5, and Groq.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _get_engine(request: Request) -> RAGEngine:
    engine: RAGEngine | None = getattr(request.app.state, "rag_engine", None)
    if engine is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="RAG engine has not been initialized.",
        )
    return engine


@app.get("/api/health", response_model=HealthResponse, tags=["Health"])
async def health_check(request: Request) -> HealthResponse:
    """Return service readiness and status of the embedding model, Qdrant DB, and Groq LLM."""
    engine = _get_engine(request)
    ready = engine.is_ready
    details = "; ".join(engine.startup_issues) if engine.startup_issues else None
    return HealthResponse(
        status="ok" if ready else "degraded",
        model_loaded=engine.embedder is not None,
        qdrant_connected=engine.qdrant_client is not None,
        collection_name=engine.collection_name,
        indexed_points=engine.indexed_points,
        llm_configured=engine.groq_client is not None,
        details=details,
    )


@app.post("/api/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(payload: ChatRequest, request: Request) -> ChatResponse:
    """Answer an HR or legal question strictly grounded in the Bangladesh Labour Act, 2006."""
    engine = _get_engine(request)
    if not engine.is_ready:
        details = "; ".join(engine.startup_issues) or "Required RAG dependencies are not ready."
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=details,
        )

    try:
        answer, citations, masked_pii = await asyncio.to_thread(
            engine.query,
            payload.question,
            payload.top_k,
            payload.translate_to_bangla,
        )
    except Exception as exc:
        logger.exception("Error processing RAG query")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to process query: {exc}",
        ) from exc

    return ChatResponse(answer=answer, citations=citations, masked_pii=masked_pii)
