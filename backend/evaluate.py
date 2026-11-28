"""Lightweight RAG evaluation script using FastEmbed, Qdrant, and Groq LLM-as-a-Judge."""

from __future__ import annotations

import json
import os
import re
import sys
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from groq import BadRequestError, Groq

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.rag_engine import RAGEngine  # noqa: E402
from app.schemas import Citation  # noqa: E402

TOP_K = 4
JUDGE_TEMPERATURE = 0.0
REPORT_PATH = BACKEND_DIR / "evaluation_report.json"


@dataclass(frozen=True)
class EvalCase:
    """Single golden test case pairing an HR/legal query with its ground-truth section."""

    id: str
    question: str
    expected_section: str


GOLDEN_DATASET: list[EvalCase] = [
    EvalCase(
        id="Q1",
        question="What is the probation period for a clerical worker?",
        expected_section="Section 4",
    ),
    EvalCase(
        id="Q2",
        question="How many weeks of maternity leave is a female worker entitled to?",
        expected_section="Section 46",
    ),
    EvalCase(
        id="Q3",
        question="How many days of casual leave with full wages does a worker get per year?",
        expected_section="Section 115",
    ),
    EvalCase(
        id="Q4",
        question="What is the normal retirement age of a worker?",
        expected_section="Section 28",
    ),
    EvalCase(
        id="Q5",
        question="Within how many working days must final dues be paid after termination or retirement?",
        expected_section="Section 30",
    ),
    EvalCase(
        id="Q6",
        question="What is the notice period for a permanent monthly-rated worker to resign?",
        expected_section="Section 27",
    ),
    EvalCase(
        id="Q7",
        question="What is the maximum daily and weekly working hours for an adolescent in a factory?",
        expected_section="Section 41",
    ),
    EvalCase(
        id="Q8",
        question="Within how many days must an employer notify the Labour Inspector of a fatal accident?",
        expected_section="Section 80",
    ),
    EvalCase(
        id="Q9",
        question="How many days of sick leave with full wages is a worker entitled to in a year?",
        expected_section="Section 116",
    ),
    EvalCase(
        id="Q10",
        question="What is the minimum space in cubic metres required per worker in a work-room?",
        expected_section="Section 56",
    ),
]

JUDGE_SYSTEM_PROMPT = """You are an impartial legal RAG evaluator grading answers about the Bangladesh Labour Act, 2006.

Evaluate the Assistant Answer against the Retrieved Legal Context and the User Question on two metrics from 0.0 to 1.0:
1. faithfulness (0.0 to 1.0): Is every factual claim and citation in the answer strictly supported by the Retrieved Legal Context without hallucination or external fabrication? (1.0 = completely grounded; 0.0 = fabricated or contradicts context).
2. relevancy (0.0 to 1.0): Does the answer directly, clearly, and accurately address the User Question? (1.0 = fully answers the question; 0.0 = irrelevant or unhelpful).

Respond ONLY with a valid JSON object matching this exact schema:
{
  "faithfulness": <float between 0.0 and 1.0>,
  "relevancy": <float between 0.0 and 1.0>,
  "reason": "<brief 1-2 sentence explanation>"
}"""


def _normalize_section(section: str) -> str:
    """Normalize section labels (e.g., 'Section 4.' -> 'section 4') for exact comparison."""
    return re.sub(r"[^\w\s]", "", section).strip().lower()


def _clamp_score(value: Any) -> float:
    """Parse and clamp a judge metric score into [0.0, 1.0]."""
    try:
        numeric = float(value)
    except (TypeError, ValueError):
        return 0.0
    return round(max(0.0, min(1.0, numeric)), 4)


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    """Parse JSON from model output, stripping optional Markdown code fences."""
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)

    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if not match:
            raise
        return json.loads(match.group(0))


def _format_context(citations: list[Citation]) -> str:
    """Format retrieved citations cleanly for the LLM judge."""
    if not citations:
        return "(No context retrieved)"
    blocks = [
        (
            f"[Source {idx}] {c.section_number} ({c.section_title}) | "
            f"Page {c.page_number}\n{c.snippet}"
        )
        for idx, c in enumerate(citations, start=1)
    ]
    return "\n\n---\n\n".join(blocks)


def judge_response(
    client: Groq,
    model: str,
    question: str,
    answer: str,
    citations: list[Citation],
) -> tuple[float, float, str]:
    """Grade faithfulness and relevancy of an answer using Groq LLM-as-a-Judge."""
    user_prompt = (
        f"User Question:\n{question}\n\n"
        f"Retrieved Legal Context:\n{_format_context(citations)}\n\n"
        f"Assistant Answer:\n{answer}"
    )

    messages = [
        {"role": "system", "content": JUDGE_SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]

    try:
        completion = client.chat.completions.create(
            model=model,
            temperature=JUDGE_TEMPERATURE,
            response_format={"type": "json_object"},
            messages=messages,
        )
    except BadRequestError:
        # Fallback if the configured model rejects response_format=json_object
        completion = client.chat.completions.create(
            model=model,
            temperature=JUDGE_TEMPERATURE,
            messages=messages,
        )

    raw_content = completion.choices[0].message.content or "{}"
    try:
        parsed = _extract_json_object(raw_content)
        faithfulness = _clamp_score(parsed.get("faithfulness"))
        relevancy = _clamp_score(parsed.get("relevancy"))
        reason = str(parsed.get("reason", "")).strip()
        return faithfulness, relevancy, reason
    except Exception as exc:
        return 0.0, 0.0, f"Judge JSON parse failure: {exc}"


def _print_summary_table(summary: dict[str, Any]) -> None:
    """Print a formatted evaluation summary table to stdout."""
    rows = [
        ("Questions Evaluated", f"{summary['total_questions']}"),
        ("Retrieval Hit Rate @4", f"{summary['retrieval_hit_rate_at_4_pct']:.2f}%"),
        ("Average Faithfulness Score", f"{summary['avg_faithfulness_pct']:.2f}%"),
        ("Average Answer Relevancy Score", f"{summary['avg_answer_relevancy_pct']:.2f}%"),
        ("Average End-to-End Latency", f"{summary['avg_latency_seconds']:.2f} s"),
    ]
    label_width = max(len(label) for label, _ in rows)
    value_width = max(len(val) for _, val in rows)
    divider = f"+-{'-' * label_width}-+-{'-' * value_width}-+"

    print("\n" + divider)
    print(f"| {'Metric'.ljust(label_width)} | {'Score'.ljust(value_width)} |")
    print(divider)
    for label, val in rows:
        print(f"| {label.ljust(label_width)} | {val.rjust(value_width)} |")
    print(divider)


def main() -> int:
    load_dotenv(BACKEND_DIR / ".env")

    engine = RAGEngine()
    print("Initializing RAG engine (FastEmbed + Qdrant + Groq)...")
    engine.load()

    if not engine.is_ready or engine.groq_client is None:
        print("\nERROR: RAG engine is not ready for evaluation:", file=sys.stderr)
        for issue in engine.startup_issues:
            print(f"  - {issue}", file=sys.stderr)
        engine.close()
        return 1

    print(
        f"Ready: collection='{engine.collection_name}' ({engine.indexed_points} chunks), "
        f"model='{engine.groq_model}', top_k={TOP_K}\n"
    )

    results: list[dict[str, Any]] = []
    try:
        total = len(GOLDEN_DATASET)
        for idx, case in enumerate(GOLDEN_DATASET, start=1):
            start_time = time.perf_counter()
            answer, citations, _ = engine.query(question=case.question, top_k=TOP_K)
            latency_seconds = round(time.perf_counter() - start_time, 4)

            retrieved_sections = [c.section_number for c in citations]
            expected_norm = _normalize_section(case.expected_section)
            retrieval_hit = any(
                _normalize_section(sec) == expected_norm for sec in retrieved_sections
            )

            faithfulness, relevancy, judge_reason = judge_response(
                client=engine.groq_client,
                model=engine.groq_model,
                question=case.question,
                answer=answer,
                citations=citations,
            )

            hit_label = "HIT " if retrieval_hit else "MISS"
            print(
                f"[{idx:02d}/{total:02d}] {case.id} | {hit_label} | "
                f"Expected: {case.expected_section:<11} | "
                f"Faith: {faithfulness * 100:5.1f}% | Rel: {relevancy * 100:5.1f}% | "
                f"{latency_seconds:.2f}s"
            )

            results.append(
                {
                    "id": case.id,
                    "question": case.question,
                    "expected_section": case.expected_section,
                    "retrieved_sections": retrieved_sections,
                    "retrieval_hit": retrieval_hit,
                    "faithfulness": faithfulness,
                    "relevancy": relevancy,
                    "judge_reason": judge_reason,
                    "latency_seconds": latency_seconds,
                    "answer": answer,
                    "citations": [c.model_dump() for c in citations],
                }
            )
    finally:
        engine.close()

    total_questions = len(results)
    hits_count = sum(1 for r in results if r["retrieval_hit"])
    hit_rate_pct = round((hits_count / total_questions) * 100, 2)
    avg_faithfulness_pct = round(
        (sum(r["faithfulness"] for r in results) / total_questions) * 100, 2
    )
    avg_relevancy_pct = round(
        (sum(r["relevancy"] for r in results) / total_questions) * 100, 2
    )
    avg_latency_seconds = round(
        sum(r["latency_seconds"] for r in results) / total_questions, 3
    )

    summary = {
        "total_questions": total_questions,
        "hits_count": hits_count,
        "retrieval_hit_rate_at_4_pct": hit_rate_pct,
        "avg_faithfulness_pct": avg_faithfulness_pct,
        "avg_answer_relevancy_pct": avg_relevancy_pct,
        "avg_latency_seconds": avg_latency_seconds,
    }

    report = {
        "metadata": {
            "evaluated_at_utc": datetime.now(timezone.utc).isoformat(),
            "embedding_model": engine.embedding_model_name,
            "collection_name": engine.collection_name,
            "indexed_points": engine.indexed_points,
            "generator_model": engine.groq_model,
            "judge_model": engine.groq_model,
            "top_k": TOP_K,
            "groq_model_override": os.getenv("GROQ_MODEL"),
        },
        "summary": summary,
        "results": results,
    }

    REPORT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    _print_summary_table(summary)
    print(f"\nDetailed report saved to: {REPORT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
