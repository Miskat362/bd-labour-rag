"""Zero-dependency PII redaction guardrail for sanitizing user queries before external LLM calls."""

from __future__ import annotations

import re

_PII_PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    (
        "Email",
        re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
        "[EMAIL_REDACTED]",
    ),
    (
        "Phone",
        re.compile(r"(?<!\d)(?:\+?88)?01[3-9]\d{2}-?\d{6}\b"),
        "[PHONE_REDACTED]",
    ),
    (
        "Employee ID",
        re.compile(r"\b(?:EMP|STAFF|ID)[-_:\s]?\d{3,8}\b", re.IGNORECASE),
        "[EMPLOYEE_ID_REDACTED]",
    ),
    (
        "NID",
        re.compile(r"\b(?:\d{10}|\d{13}|\d{17})\b"),
        "[NID_REDACTED]",
    ),
)


def mask_pii(text: str) -> tuple[str, list[str]]:
    """Redact emails, Bangladeshi phone numbers, NID numbers, and employee IDs from text.

    Returns:
        A tuple of `(sanitized_text, detected_categories)` where `detected_categories`
        lists unique PII category labels in the order they were matched.
    """
    sanitized = text
    detected: list[str] = []

    for label, pattern, replacement in _PII_PATTERNS:
        sanitized, count = pattern.subn(replacement, sanitized)
        if count > 0 and label not in detected:
            detected.append(label)

    return sanitized, detected
