# Data Ingestion & Chunking Pipeline

This document details how the raw 144-page **Bangladesh Labour Act, 2006 (English Amended Version)** PDF was transformed into the cleaned structured dataset ([`backend/data/bd_labour_act_2006_full.json`](../backend/data/bd_labour_act_2006_full.json)) and indexed into the local Qdrant vector database ([`backend/qdrant_bd_labour_db/`](../backend/qdrant_bd_labour_db/)).

---

## 1. Regex Section Parser & Cleaning

The offline ingestion pipeline processed the official PDF using `PyMuPDF` (`fitz`) with rule-based cleaning and regular-expression boundary detection:

1. **Page-Aware Extraction:** Text is extracted sequentially per PDF page while tracking the 1-indexed `page_number` (`1` to `144`), stripping recurring headers/footers and normalizing line breaks.
2. **Chapter & Section Boundary Detection:**
   - Chapter headings (e.g., `CHAPTER I - PRELIMINARY`, `CHAPTER II - CONDITIONS OF EMPLOYMENT AND SERVICE`) are tracked as running state and attached to every subsequent section.
   - Section boundaries match statutory numbering patterns (supporting standard numbers like `Section 4` as well as amended insertions like `Section 3A`), separating `section_number` and `section_title` from the statutory body.
3. **Schedule Cutoff (`Page 136`):**
   - Parsing terminates cleanly right before **`THE SCHEDULES`** on page 136 so statutory provisions (`Section 1` through `Section 354`, **317 active sections** after repealed/omitted numbers) are indexed without noisy schedule forms.

### Known Raw PDF Edge Case
- Around **Page 19**, `Section 26` (*"Termination of employment of worker by an employer otherwise than by dismissal"*) merged into the tail end of `Section 25` due to PDF line-break formatting. Retrieval still surfaces the provision accurately for termination-related queries; a targeted JSON split + re-index script can separate it cleanly if needed in a future polish pass.

---

## 2. Context-Preserving Chunking Strategy

Legal documents suffer severe retrieval degradation when long sections are split into arbitrary fixed-size windows—a chunk containing sub-section `(8)` loses which Section, Chapter, or Act it belongs to.

To solve this, the pipeline applies **hierarchical header injection** alongside `RecursiveCharacterTextSplitter` (`chunk_size=1200`, `chunk_overlap=150`):

- **Short Sections (Single Chunk):** Stored intact with a full prefix header:
  ```text
  Chapter: CHAPTER II - CONDITIONS OF EMPLOYMENT AND SERVICE | Section 3 (Conditions of service): (1) In every establishment...
  ```
- **Multi-Page / Large Sections (e.g., *Section 2: Definitions*):**
  Section 2 spans pages 2–9 with 77 statutory definitions (`(1)` through `(77)`). When split across `1200`-character windows, each chunk receives a parent-section context header indicating both the section identity and part index:
  ```text
  [Section 4 - Classification of workers and probation period (Part 6)]: . (8) The period of probation for a worker whose function is of clerical nature shall be 6 (six) months...
  ```

This guarantees that every chunk out of the **731 indexed vectors** remains self-contained during semantic similarity matching and provides complete legal attribution when passed to the Groq LLM.

---

## 3. Data Schemas

### Structured Section JSON (`backend/data/bd_labour_act_2006_full.json`)
Contains an array of **317 objects**, one per active section:

```json
{
  "act_name": "Bangladesh Labour Act, 2006",
  "chapter": "CHAPTER II - CONDITIONS OF EMPLOYMENT AND SERVICE",
  "section_number": "Section 4",
  "section_title": "Classification of workers and probation period",
  "page_number": 10,
  "content": "Chapter: CHAPTER II - CONDITIONS OF EMPLOYMENT AND SERVICE | Section 4 (Classification of workers and probation period): ..."
}
```

### Qdrant Vector Point Payload (`collection: bd_labour_law`)
Each of the **731 points** stores a 384-dimensional `BAAI/bge-small-en-v1.5` embedding (Cosine distance) and the following payload fields read by [`backend/app/rag_engine.py`](../backend/app/rag_engine.py):

| Field | Type | Description |
| :--- | :--- | :--- |
| `text` | `string` | Chunk text (with injected chapter/section header). |
| `chapter` | `string` | Official Chapter heading from the Act. |
| `section_number` | `string` | Statutory section identifier (e.g., `"Section 4"`). |
| `section_title` | `string` | Official title of the section. |
| `page_number` | `integer` | Starting page number in the 144-page PDF. |
