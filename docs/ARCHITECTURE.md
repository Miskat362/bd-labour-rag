# System Architecture

**LabourLaw AI** is a full-stack Retrieval-Augmented Generation (RAG) system built for grounded legal and HR compliance queries on the **Bangladesh Labour Act, 2006 (English Amended Version)**.

The architecture separates heavy offline document parsing/indexing from a lightweight, low-memory online serving stack designed to run smoothly on a **4GB RAM Linux** host.

---

## 1. End-to-End Data Flow

```text
+---------------------------------------------------------------------------------------------------+
|                                  OFFLINE ETL & VECTOR INDEXING                                    |
+---------------------------------------------------------------------------------------------------+
|  144-page Official PDF (Bangladesh Labour Act, 2006)                                              |
|        │  PyMuPDF text extraction + schedule cutoff (before "THE SCHEDULES", page 136)            |
|        ▼                                                                                          |
|  317 Active Statutory Sections (Sections 1–354) ──► backend/data/bd_labour_act_2006_full.json     |
|        │  RecursiveCharacterTextSplitter (chunk_size=1200, overlap=150) + parent header injection |
|        ▼                                                                                          |
|  731 Context-Preserving Chunks ──► BAAI/bge-small-en-v1.5 (384-dim Cosine vectors)                |
|        │                                                                                          |
|        ▼                                                                                          |
|  Local Qdrant Storage ──► backend/qdrant_bd_labour_db/ (collection: "bd_labour_law", 3.5 MB)      |
+---------------------------------------------------------------------------------------------------+

+---------------------------------------------------------------------------------------------------+
|                                ONLINE QUERY, PRIVACY & SYNTHESIS                                  |
+---------------------------------------------------------------------------------------------------+
|  [User Query (EN / BN)] (React + Vite + TypeScript + Tailwind UI)                                 |
|        │  POST /api/chat { question, top_k=4, translate_to_bangla }                               |
|        ▼                                                                                          |
|  [FastAPI Backend + Lifespan Singleton] (backend/app/main.py)                                     |
|        │                                                                                          |
|        ├──► 1. PII Redaction Guardrail (backend/app/privacy.py)                                   |
|        │       Masks Emails, BD Phones, Staff/Employee IDs, and NIDs before external LLM calls    |
|        │                                                                                          |
|        ├──► 2. Query Embedding (FastEmbed ONNX: BAAI/bge-small-en-v1.5)                           |
|        │       Produces normalized 384-dim vector without PyTorch overhead                        |
|        │                                                                                          |
|        ├──► 3. Top-K Cosine Retrieval (QdrantClient path="./qdrant_bd_labour_db")                 |
|        │       Returns top 4 chunks + Section, Title, Chapter, Page, and similarity score         |
|        │                                                                                          |
|        └──► 4. Grounded LLM Synthesis (Groq Cloud API: openai/gpt-oss-120b, temperature=0.1)      |
|                Enforces strict context-only grounding, [Section X, Page Y] citations & BN mode    |
|        │                                                                                          |
|        ▼                                                                                          |
|  JSON { answer, citations[], masked_pii[] }                                                       |
|        │                                                                                          |
|        ▼                                                                                          |
|  [Grounded Legal Brief + Clickable Source Citation Cards + Privacy Shield Badge]                  |
+---------------------------------------------------------------------------------------------------+
```

---

## 2. Offline ETL Pipeline

1. **Source Extraction:** The 144-page amended English PDF of the Bangladesh Labour Act, 2006 is parsed page-by-page using `PyMuPDF`, capturing page numbers and structural headings.
2. **Schedule Boundary Filtering:** Extraction halts cleanly before `THE SCHEDULES` on page 136 so statutory sections (`Section 1` through `Section 354`, totaling **317 active sections**) are isolated from schedule forms and tables.
3. **Context-Preserving Chunking:** Using `RecursiveCharacterTextSplitter` (`chunk_size=1200`, `chunk_overlap=150`), concise sections stay intact as single chunks while long sections are split with injected parent headers. This yields **731 chunks** stored in Qdrant (`bd_labour_law` collection, 384-dimensional Cosine distance).

> For parser details, header injection mechanics, and JSON/Qdrant schemas, see [`DATA_PIPELINE.md`](DATA_PIPELINE.md).

---

## 3. Online Retrieval & Generation Pipeline

| Layer | Component | Role |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite, TypeScript, Tailwind CSS v4 | Split-screen Legal-Tech UI (`#0F172A` / `#F8FAFC` / Emerald), Markdown brief rendering (`react-markdown` + `remark-gfm`), interactive citation drawer, Bangla toggle, and privacy alert badge. |
| **API Gateway** | FastAPI + Pydantic v2 (`backend/app/main.py`, `schemas.py`) | Request validation, CORS configuration, `/api/health` readiness diagnostics, and `/api/chat` orchestration via `asyncio.to_thread` to avoid blocking the ASGI event loop. |
| **Privacy Layer** | `backend/app/privacy.py` | Zero-dependency `re`-based PII redaction executed before embedding/retrieval and Groq API transmission. |
| **Embeddings** | `fastembed.TextEmbedding` (`BAAI/bge-small-en-v1.5`) | Generates 384-dim query embeddings matching the offline index via ONNX Runtime. |
| **Vector Store** | `qdrant-client` (local embedded path mode) | Executes Cosine similarity search via `query_points` (with `search` fallback for older client APIs). |
| **LLM Inference** | Groq Cloud SDK (`openai/gpt-oss-120b`, `temp=0.1`) | Synthesizes structured Markdown answers strictly grounded in retrieved chunks with inline `[Section X, Page Y]` citations. |

---

## 4. 4GB RAM Linux Optimization Decisions

Running a local vector RAG service on a memory-constrained 4GB RAM Linux machine drove three intentional architectural choices:

1. **ONNX `fastembed` Instead of `sentence-transformers` + PyTorch:**
   - Installing `sentence-transformers` pulls in full `torch` (~1.5 GB+ resident memory and multi-GB disk footprint).
   - Switching to Qdrant's `fastembed` (`ONNX Runtime` backend) keeps embedding inference memory around ~150–250 MB while producing vector outputs compatible with `BAAI/bge-small-en-v1.5`.
2. **Embedded Local Qdrant (`QdrantClient(path=...)`):**
   - Eliminates the need for a separate Qdrant server process or Docker container, saving several hundred MB of RAM while keeping the 3.5 MB pre-indexed SQLite-backed vector store directly inside the repository.
   - Note: Local file-backed Qdrant acquires an exclusive `.lock` per process, so `uvicorn` must be stopped before running `evaluate.py`.
3. **FastAPI `lifespan` Singleton Loading:**
   - The `TextEmbedding` model, `QdrantClient`, and `Groq` client are initialized once at server startup in `lifespan()` and cleanly closed on shutdown, preventing repeated model reloads per request.
