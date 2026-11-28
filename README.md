# LabourLaw AI — Enterprise RAG Legal Assistant (Bangladesh Labour Act, 2006)

[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Qdrant](https://img.shields.io/badge/Qdrant-Local%20Vector%20DB-DC244C?logo=qdrant&logoColor=white)](https://qdrant.tech/)
[![FastEmbed](https://img.shields.io/badge/FastEmbed-ONNX%20BGE--small-059669)](https://github.com/qdrant/fastembed)
[![React + TypeScript](https://img.shields.io/badge/React%20%2B%20TypeScript-Vite%20%7C%20Tailwind-61DAFB?logo=react&logoColor=0F172A)](https://react.dev/)

An enterprise-grade, full-stack **Retrieval-Augmented Generation (RAG)** legal and HR compliance assistant specialized in the **Bangladesh Labour Act, 2006 (English Amended Version)**. Designed for zero-hallucination statutory QA, every response cites exact **Section Numbers** and **Page Numbers** and lets users inspect verbatim excerpts from the Act.

---

## Project Overview

- **Zero-Hallucination Statutory Grounding:** Prompted and constrained to answer strictly from retrieved passages of the Bangladesh Labour Act, 2006 (`317` active sections indexed before *The Schedules*). Out-of-domain or unsupported queries are explicitly refused rather than fabricated.
- **Verifiable Section & Page Citations:** Every response embeds inline `[Section X, Page Y]` citations backed by structured source cards showing Section Number, Section Title, Page Number, and vector similarity score.
- **Interactive Source Verification Drawer:** Clicking any retrieved source opens a modal displaying the exact Chapter and verbatim statutory text from the Act, with keyboard navigation and one-click excerpt copying.
- **Bilingual Output Toggle (`English` | `বাংলা অনুবাদ`):** Switch between formal English legal briefs and clear Bangla translations while preserving exact statutory Section and Page citations.

---

## System Architecture

```text
+--------------------------------------------------------------------------------------+
|                          OFFLINE INGESTION & INDEXING PIPELINE                       |
+--------------------------------------------------------------------------------------+
|  144-page Official PDF (Bangladesh Labour Act, 2006)                                 |
|        |  PyMuPDF extraction & schedule boundary filtering                           |
|        v                                                                             |
|  317 Active Sections  --->  backend/data/bd_labour_act_2006_full.json                |
|        |  RecursiveCharacterTextSplitter (chunk_size=1200, overlap=150)              |
|        v                                                                             |
|  731 Contextual Chunks  --->  BAAI/bge-small-en-v1.5 (384-dim Cosine)                |
|        |                                                                             |
|        v                                                                             |
|  Qdrant Local Vector DB  --->  backend/qdrant_bd_labour_db/ (collection: bd_labour_law)|
+--------------------------------------------------------------------------------------+

+----------------------------------------------------------------------------------------------+
|                                ONLINE QUERY & VERIFICATION FLOW                              |
+----------------------------------------------------------------------------------------------+
|  [User Query (EN / BN)] ──► [FastAPI + PII Redaction Guardrail] ──► [Top-K Cosine Retrieval] |
|        │                                                                                     |
|        ├──► 0. PII Guardrail (privacy.py): Redact Emails, BD Phones, NIDs, Staff IDs         |
|        ├──► 1. Query Embedding: FastEmbed ONNX (BAAI/bge-small-en-v1.5)                      |
|        ├──► 2. Vector Search: QdrantClient(path="./qdrant_bd_labour_db")                     |
|        └──► 3. Grounded Synthesis: Groq Cloud API (openai/gpt-oss-120b, temp=0.1)            |
|        │                                                                                     |
|        ▼                                                                                     |
|  { answer, citations[], masked_pii[] } ──► [Grounded Legal Brief + Citations + Privacy Shield]|
+----------------------------------------------------------------------------------------------+
```

---

## Key Engineering Highlights

- **Zero-Dependency PII Redaction Guardrail (`privacy.py`):** Built a regex-based privacy sanitization layer that intercepts incoming queries to mask sensitive employee identifiers (Bangladeshi NIDs, phone numbers, emails, and Staff/Employee IDs) before external Groq LLM inference, surfacing a live privacy shield alert in the UI.
- **Domain-Specific Statutory Chunking:** Preserves short sections intact and attaches Chapter, Section Number, Section Title, and Page Number metadata to every split chunk across large sections (e.g., Section 2 definitions), producing `731` retrieval-ready chunks across `317` active sections.
- **Low-Memory 4GB RAM Optimization:** Replaces heavy PyTorch + `sentence-transformers` runtime dependencies with Qdrant's ONNX-powered **`fastembed`** (`BAAI/bge-small-en-v1.5`), keeping backend RAM footprint minimal on constrained Linux environments without sacrificing embedding parity.
- **Zero-Rebuild Startup:** The pre-indexed local Qdrant vector store (`3.5 MB`) and cleaned JSON dataset (`496 KB`) are included in the repository so contributors can clone and run the full stack immediately.
- **Lifespan Resource Caching:** FastAPI `lifespan` initializes the ONNX embedding model, local Qdrant connection, and Groq client once at boot and releases Qdrant locks cleanly on shutdown.

---

## Engineering Documentation

Deep-dive technical documentation is available in the [`docs/`](docs/) directory:

- [**System Architecture (`docs/ARCHITECTURE.md`)**](docs/ARCHITECTURE.md) — Offline ETL pipeline, online retrieval/generation flow, ASCII architecture diagram, and 4GB RAM Linux optimizations.
- [**Data Pipeline & Chunking (`docs/DATA_PIPELINE.md`)**](docs/DATA_PIPELINE.md) — Regex section parser, multi-page header injection (e.g., *Section 2: Definitions*), and JSON/Qdrant payload schemas.
- [**Security & Evaluation (`docs/SECURITY_AND_EVALUATION.md`)**](docs/SECURITY_AND_EVALUATION.md) — Zero-dependency PII redaction guardrail (`privacy.py`), anti-hallucination prompting, and LLM-as-a-Judge benchmark methodology.

---

## Automated Evaluation Metrics

Evaluated against a **10-question Golden HR & Legal Benchmark** using [`backend/evaluate.py`](backend/evaluate.py) (`top_k=4`, `openai/gpt-oss-120b` generator & `temperature=0.0` LLM-as-a-Judge). Full per-query results are saved in [`backend/evaluation_report.json`](backend/evaluation_report.json).

| Evaluation Metric | Score | Notes |
| :--- | :---: | :--- |
| **Retrieval Hit Rate @4** | **100.00%** | 10 / 10 ground-truth sections retrieved in Top-4 |
| **Average Faithfulness Score** | **100.00%** | Every claim strictly grounded in retrieved statutory text |
| **Average Answer Relevancy Score** | **99.00%** | Direct, actionable responses to HR & legal queries |
| **Average End-to-End Latency** | **7.38 s** | Includes ONNX embedding, Qdrant lookup & Groq generation |

To re-run the evaluation suite (stop `uvicorn` first so local Qdrant file lock is free):

```bash
cd backend
source .venv/bin/activate
python evaluate.py
```

---

## Screenshots

### Consultation Workspace & Grounded Briefs
![Workspace UI](screenshots/workspace.png)

### Interactive Statutory Citation Drawer
![Citation Drawer](screenshots/citations.png)

---

## Repository Structure

```text
bd-labour-rag/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI entry point, lifespan & CORS
│   │   ├── privacy.py               # Zero-dependency PII redaction guardrail
│   │   ├── rag_engine.py            # FastEmbed, Qdrant retrieval & Groq LLM logic
│   │   └── schemas.py               # Pydantic request/response contracts
│   ├── data/
│   │   └── bd_labour_act_2006_full.json
│   ├── qdrant_bd_labour_db/         # Pre-indexed local Qdrant collection (731 chunks)
│   ├── evaluate.py                  # Golden-set + LLM-as-a-Judge evaluation script
│   ├── evaluation_report.json       # Benchmark output metrics
│   ├── .env.example                 # Environment variable template
│   └── requirements.txt
├── docs/
│   ├── ARCHITECTURE.md              # Offline/online pipeline & 4GB RAM optimizations
│   ├── DATA_PIPELINE.md             # Regex parser, chunking & JSON/Qdrant schemas
│   └── SECURITY_AND_EVALUATION.md   # PII guardrail, prompt safety & benchmark report
├── frontend/                        # React + Vite + TypeScript + Tailwind CSS UI
│   ├── src/
│   ├── package.json
│   ├── pnpm-lock.yaml
│   └── vite.config.ts
├── screenshots/                     # UI screenshots for documentation
└── README.md
```

---

## Local Setup Instructions

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and **pnpm**
- A **Groq Cloud API Key** ([console.groq.com](https://console.groq.com/))

### 1. Clone the Repository
```bash
git clone https://github.com/<your-username>/bd-labour-rag.git
cd bd-labour-rag
```

### 2. Backend Setup (FastAPI + Qdrant + FastEmbed)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# Edit backend/.env and add your real GROQ_API_KEY
```

Start the FastAPI server:
```bash
uvicorn app.main:app --reload --port 8000
```
Verify health at `http://127.0.0.1:8000/api/health`.

### 3. Frontend Setup (React + Vite + Tailwind CSS)
Open a new terminal from the project root:
```bash
cd frontend
pnpm install
pnpm dev
```
Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.
