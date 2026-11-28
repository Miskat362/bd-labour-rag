"""Pydantic request and response schemas for the RAG API."""

from pydantic import BaseModel, Field, field_validator


class ChatRequest(BaseModel):
    """Request payload for querying the Bangladesh Labour Act, 2006 assistant."""

    question: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="HR or legal question regarding the Bangladesh Labour Act, 2006.",
    )
    top_k: int = Field(
        default=4,
        ge=1,
        le=20,
        description="Number of relevant legal chunks to retrieve from Qdrant.",
    )
    translate_to_bangla: bool = Field(
        default=False,
        description="If true, instruct the assistant to respond in Bangla while preserving exact citations.",
    )

    @field_validator("question")
    @classmethod
    def strip_and_validate_question(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Question must not be empty or whitespace.")
        return cleaned


class Citation(BaseModel):
    """A single retrieved statutory chunk supporting the generated answer."""

    section_number: str = Field(..., description="Section number (e.g., 'Section 4').")
    section_title: str = Field(..., description="Official section title.")
    chapter: str = Field(..., description="Chapter heading from the Act.")
    page_number: int = Field(..., ge=0, description="Page number in the official 144-page PDF.")
    relevance_score: float = Field(..., description="Cosine similarity score from Qdrant.")
    snippet: str = Field(..., description="Retrieved text passage from the Act.")


class ChatResponse(BaseModel):
    """Structured response containing the grounded Markdown answer and citations."""

    answer: str = Field(..., description="Markdown-formatted answer with inline section/page citations.")
    citations: list[Citation] = Field(
        default_factory=list,
        description="List of retrieved statutory sources used to ground the answer.",
    )
    masked_pii: list[str] = Field(
        default_factory=list,
        description="Categories of PII detected and redacted before sending the prompt to Groq.",
    )


class HealthResponse(BaseModel):
    """Service readiness and dependency status."""

    status: str = Field(..., description="'ok' when all dependencies are ready, 'degraded' otherwise.")
    model_loaded: bool = Field(..., description="Whether the BGE embedding model is loaded.")
    qdrant_connected: bool = Field(..., description="Whether the local Qdrant collection is loaded.")
    collection_name: str = Field(..., description="Configured Qdrant collection name.")
    indexed_points: int | None = Field(
        default=None,
        description="Total indexed vectors in the Qdrant collection, if connected.",
    )
    llm_configured: bool = Field(..., description="Whether the Groq API client is configured.")
    details: str | None = Field(
        default=None,
        description="Diagnostic message when any component is not yet ready.",
    )
