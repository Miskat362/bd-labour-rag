"""Core RAG engine: BGE query embedding, local Qdrant retrieval, and Groq LLM generation."""

from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Any

from fastembed import TextEmbedding
from groq import Groq
from qdrant_client import QdrantClient

from app.privacy import mask_pii
from app.schemas import Citation

logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parent.parent

DEFAULT_QDRANT_PATH = "./qdrant_bd_labour_db"
DEFAULT_COLLECTION_NAME = "bd_labour_law"
DEFAULT_EMBEDDING_MODEL = "BAAI/bge-small-en-v1.5"
DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b"
GROQ_TEMPERATURE = 0.1

SYSTEM_PROMPT_BASE = """You are an expert legal and HR assistant specializing strictly in the **Bangladesh Labour Act, 2006 (English Amended Version)**.

Follow these rules without exception:
1. **Strict Grounding:** Answer ONLY using the statutory excerpts provided in the Context below. Do NOT use external legal knowledge, personal assumptions, or extrapolate beyond the text.
2. **Mandatory Citations:** Every factual or legal statement in your answer MUST include an exact inline citation specifying the Section Number and Page Number from the context, formatted as `[Section X, Page Y]` (e.g., `[Section 4, Page 10]`).
3. **Zero Hallucination / Out-of-Domain Refusal:** If the provided context does not contain enough information to answer the user's question—or if the question is unrelated to the Bangladesh Labour Act, 2006—explicitly state:
   "The retrieved provisions of the Bangladesh Labour Act, 2006 do not contain information to answer this question."
   Do not speculate, invent section numbers, or answer from general knowledge.
4. **Clarity & Formatting:** Present your response in clean, structured Markdown (bullet points, numbered lists, or tables where appropriate) suitable for HR and legal professionals."""

BANGLA_INSTRUCTION = """
5. **Language Requirement (Bangla):** Write your entire explanation and headings in clear, professional **Bangla (বাংলা)**, while keeping the exact Section Numbers and Page Numbers clearly visible in citations (e.g., `[Section 4, Page 10]`)."""


def _resolve_backend_path(raw_path: str) -> Path:
    """Resolve relative paths against the backend/ directory."""
    candidate = Path(raw_path)
    if candidate.is_absolute():
        return candidate
    return (BACKEND_DIR / candidate).resolve()


class RAGEngine:
    """Manages lifecycle and inference for embeddings, Qdrant vector search, and Groq LLM."""

    def __init__(
        self,
        qdrant_path: str | None = None,
        collection_name: str | None = None,
        embedding_model_name: str | None = None,
        groq_model: str | None = None,
        groq_api_key: str | None = None,
    ) -> None:
        self.qdrant_path = _resolve_backend_path(
            qdrant_path or os.getenv("QDRANT_PATH", DEFAULT_QDRANT_PATH)
        )
        self.collection_name = collection_name or os.getenv(
            "QDRANT_COLLECTION", DEFAULT_COLLECTION_NAME
        )
        self.embedding_model_name = embedding_model_name or os.getenv(
            "EMBEDDING_MODEL", DEFAULT_EMBEDDING_MODEL
        )
        self.groq_model = groq_model or os.getenv("GROQ_MODEL", DEFAULT_GROQ_MODEL)
        self.groq_api_key = (
            groq_api_key if groq_api_key is not None else os.getenv("GROQ_API_KEY", "")
        ).strip()

        self.embedder: TextEmbedding | None = None
        self.qdrant_client: QdrantClient | None = None
        self.groq_client: Groq | None = None
        self.indexed_points: int | None = None
        self.startup_issues: list[str] = []

    def load(self) -> None:
        """Load the FastEmbed ONNX embedding model, connect to Qdrant, and initialize Groq."""
        self.startup_issues.clear()

        logger.info("Loading FastEmbed model: %s", self.embedding_model_name)
        self.embedder = TextEmbedding(model_name=self.embedding_model_name)

        self._init_qdrant()
        self._init_groq()

    def _init_qdrant(self) -> None:
        """Connect to the pre-built Qdrant directory without creating an empty DB if missing."""
        if not self.qdrant_path.exists() or not any(self.qdrant_path.iterdir()):
            issue = (
                f"Qdrant directory '{self.qdrant_path}' is missing or empty. "
                "Place your extracted qdrant_bd_labour_db contents there and restart."
            )
            logger.warning(issue)
            self.startup_issues.append(issue)
            return

        client = QdrantClient(path=str(self.qdrant_path))
        if not client.collection_exists(self.collection_name):
            client.close()
            issue = (
                f"Collection '{self.collection_name}' was not found in '{self.qdrant_path}'."
            )
            logger.warning(issue)
            self.startup_issues.append(issue)
            return

        count_result = client.count(collection_name=self.collection_name, exact=True)
        self.qdrant_client = client
        self.indexed_points = int(count_result.count)
        logger.info(
            "Connected to Qdrant collection '%s' (%d indexed chunks).",
            self.collection_name,
            self.indexed_points,
        )

    def _init_groq(self) -> None:
        """Initialize the Groq client if a valid API key is present."""
        if not self.groq_api_key or self.groq_api_key == "your_groq_api_key_here":
            issue = "GROQ_API_KEY is not configured in backend/.env."
            logger.warning(issue)
            self.startup_issues.append(issue)
            return

        self.groq_client = Groq(api_key=self.groq_api_key)
        logger.info("Initialized Groq client with model '%s'.", self.groq_model)

    def close(self) -> None:
        """Release Qdrant file locks on application shutdown."""
        if self.qdrant_client is not None:
            self.qdrant_client.close()
            self.qdrant_client = None

    @property
    def is_ready(self) -> bool:
        """Return True when embedder, Qdrant collection, and Groq client are all ready."""
        return (
            self.embedder is not None
            and self.qdrant_client is not None
            and self.groq_client is not None
        )

    def _search_qdrant(self, query_vector: list[float], top_k: int) -> list[Any]:
        """Run dense vector search supporting both modern query_points and legacy search APIs."""
        assert self.qdrant_client is not None

        if hasattr(self.qdrant_client, "query_points"):
            response = self.qdrant_client.query_points(
                collection_name=self.collection_name,
                query=query_vector,
                limit=top_k,
                with_payload=True,
            )
            return list(response.points)

        return list(
            self.qdrant_client.search(
                collection_name=self.collection_name,
                query_vector=query_vector,
                limit=top_k,
                with_payload=True,
            )
        )

    def retrieve(self, question: str, top_k: int = 4) -> list[Citation]:
        """Encode the user query with FastEmbed and retrieve the top_k matching chunks from Qdrant."""
        if self.embedder is None or self.qdrant_client is None:
            raise RuntimeError("RAG retrieval components are not initialized.")

        query_vector = next(self.embedder.embed([question])).tolist()
        hits = self._search_qdrant(query_vector=query_vector, top_k=top_k)

        citations: list[Citation] = []
        for hit in hits:
            payload = hit.payload or {}
            raw_page = payload.get("page_number", 0)
            try:
                page_number = int(raw_page)
            except (TypeError, ValueError):
                page_number = 0

            citations.append(
                Citation(
                    section_number=str(payload.get("section_number", "Unknown Section")),
                    section_title=str(payload.get("section_title", "")),
                    chapter=str(payload.get("chapter", "")),
                    page_number=page_number,
                    relevance_score=round(float(getattr(hit, "score", 0.0) or 0.0), 4),
                    snippet=str(payload.get("text", "")),
                )
            )
        return citations

    def generate_answer(
        self,
        question: str,
        citations: list[Citation],
        translate_to_bangla: bool = False,
    ) -> str:
        """Generate a strictly grounded Markdown response using Groq."""
        if self.groq_client is None:
            raise RuntimeError("Groq client is not configured.")

        if not citations:
            return (
                "The retrieved provisions of the Bangladesh Labour Act, 2006 "
                "do not contain information to answer this question."
            )

        context_blocks = [
            (
                f"[Source {idx}]\n"
                f"Chapter: {c.chapter}\n"
                f"Section: {c.section_number} — {c.section_title}\n"
                f"Page: {c.page_number}\n"
                f"Text:\n{c.snippet}"
            )
            for idx, c in enumerate(citations, start=1)
        ]
        context_text = "\n\n---\n\n".join(context_blocks)

        system_prompt = SYSTEM_PROMPT_BASE + (
            BANGLA_INSTRUCTION if translate_to_bangla else ""
        )
        user_prompt = (
            f"Context from the Bangladesh Labour Act, 2006:\n\n"
            f"{context_text}\n\n"
            f"---\n\n"
            f"Question: {question}"
        )

        completion = self.groq_client.chat.completions.create(
            model=self.groq_model,
            temperature=GROQ_TEMPERATURE,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )
        content = completion.choices[0].message.content or ""
        return content.strip()

    def query(
        self,
        question: str,
        top_k: int = 4,
        translate_to_bangla: bool = False,
    ) -> tuple[str, list[Citation], list[str]]:
        """Sanitize PII, retrieve relevant sections, and generate a grounded response."""
        sanitized_question, masked_pii = mask_pii(question)
        citations = self.retrieve(question=sanitized_question, top_k=top_k)
        answer = self.generate_answer(
            question=sanitized_question,
            citations=citations,
            translate_to_bangla=translate_to_bangla,
        )
        return answer, citations, masked_pii
