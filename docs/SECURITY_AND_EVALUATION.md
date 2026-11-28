# Security Guardrails & Automated Evaluation

This document covers the privacy and grounding guardrails enforced at inference time and the automated benchmark methodology used to verify retrieval and generation quality.

---

## 1. Zero-Dependency PII Redaction Guardrail

Because legal and HR queries frequently reference real employee details before hitting an external LLM API (Groq Cloud), [`backend/app/privacy.py`](../backend/app/privacy.py) implements a zero-dependency sanitization layer using Python's built-in `re` module (`mask_pii(text: str) -> tuple[str, list[str]]`).

### Sanitization Rules & Ordering
Patterns are applied in a strict order to avoid cross-pattern collisions (for instance, preventing a 13-digit `+8801...` phone number from matching the 13-digit NID pattern, or a 17-digit NID containing `017...` from matching the phone pattern):

| Order | Category | Regex Pattern | Replacement Token |
| :---: | :--- | :--- | :--- |
| 1 | **Email** | `\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b` | `[EMAIL_REDACTED]` |
| 2 | **Phone (BD)** | `(?<!\d)(?:\+?88)?01[3-9]\d{2}-?\d{6}\b` | `[PHONE_REDACTED]` |
| 3 | **Employee ID** | `\b(?:EMP\|STAFF\|ID)[-_:\s]?\d{3,8}\b` *(case-insensitive)* | `[EMPLOYEE_ID_REDACTED]` |
| 4 | **NID** | `\b(?:\d{10}\|\d{13}\|\d{17})\b` | `[NID_REDACTED]` |

### End-to-End Integration
1. `RAGEngine.query()` invokes `mask_pii(question)` **before** vector retrieval and **before** constructing the Groq prompt, so raw PII never leaves the local server.
2. `POST /api/chat` returns `masked_pii: list[str]` alongside `answer` and `citations` ([`backend/app/schemas.py`](../backend/app/schemas.py)).
3. When `masked_pii` is non-empty, the React UI renders an amber shield indicator beneath the user's message:
   > `🛡️ Privacy Guardrail: Sensitive info (<categories>) was redacted before AI processing.`

---

## 2. Anti-Hallucination Prompt Guardrails

In [`backend/app/rag_engine.py`](../backend/app/rag_engine.py), `SYSTEM_PROMPT_BASE` and `GROQ_TEMPERATURE = 0.1` enforce strict statutory fidelity:

- **Context-Only Answering:** The LLM is instructed to rely exclusively on the retrieved Qdrant excerpts and never introduce external legal knowledge or extrapolate beyond the text.
- **Mandatory Inline Citations:** Every factual or legal claim must include an exact `[Section X, Page Y]` citation grounded in the retrieved payload metadata.
- **Explicit Out-of-Domain Refusal:** When retrieved chunks lack sufficient evidence (e.g., off-topic queries), the assistant outputs:
  > *"The retrieved provisions of the Bangladesh Labour Act, 2006 do not contain information to answer this question."*
- **Bangla Translation Guardrail (`translate_to_bangla=True`):** Instructs the model to translate explanations into clear Bangla (`বাংলা`) while preserving exact English/numeric Section and Page citations.

---

## 3. Automated Evaluation Methodology

Rather than installing heavy evaluation frameworks (`ragas`, `torch`) on a 4GB RAM Linux host, [`backend/evaluate.py`](../backend/evaluate.py) implements a lightweight evaluation harness reusing `RAGEngine` and Groq LLM-as-a-Judge.

### Golden Benchmark Dataset (10 Queries)
Ten realistic HR and statutory compliance queries paired with ground-truth sections (`top_k=4`):

| ID | Question Summary | Expected Section |
| :---: | :--- | :--- |
| `Q1` | Probation period for a clerical worker | `Section 4` |
| `Q2` | Maternity leave duration for female workers | `Section 46` |
| `Q3` | Annual casual leave with full wages | `Section 115` |
| `Q4` | Normal retirement age of a worker | `Section 28` |
| `Q5` | Final dues payment timeline after cessation | `Section 30` |
| `Q6` | Notice period for permanent monthly-rated resignation | `Section 27` |
| `Q7` | Daily/weekly working hours for adolescents in factories | `Section 41` |
| `Q8` | Deadline to notify Labour Inspector of fatal accidents | `Section 80` |
| `Q9` | Annual sick leave with full wages | `Section 116` |
| `Q10` | Minimum work-room space in cubic metres per worker | `Section 56` |

### Grading & Results
Each generated answer is graded by `openai/gpt-oss-120b` (`temperature=0.0`, JSON output) against the retrieved statutory context on `faithfulness` (`0.0–1.0`) and `relevancy` (`0.0–1.0`). Full per-query outputs are archived in [`backend/evaluation_report.json`](../backend/evaluation_report.json).

| Metric | Observed Score |
| :--- | :---: |
| **Retrieval Hit Rate @4** | **100.00%** (`10 / 10` hits) |
| **Average Faithfulness Score** | **100.00%** |
| **Average Answer Relevancy Score** | **99.00%** |
| **Average End-to-End Latency** | **7.38 s** |

### Running the Benchmark
Stop `uvicorn` first to release Qdrant's local file lock, then run:
```bash
cd backend
source .venv/bin/activate
python evaluate.py
```
