"""
PII & secret redaction before sending user prompts or history to external AI providers.
Ensures passwords, 2FA/TOTP codes, tokens, API keys, emails, phone numbers, and IDs
are stripped before leaving the Qolqanat backend.
"""
import re

_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    # Explicit password assignments in RU/KZ/EN
    (
        re.compile(
            r"(?i)\b(password|passwd|pwd|пароль|құпиясөз|құпия\s+сөз)\s*[:=\-–]?\s*([^\s,;]{3,})"
        ),
        r"\1: [REDACTED_PASSWORD]",
    ),
    # Explicit 2FA / TOTP / OTP / verification codes (4-8 digits near keyword)
    (
        re.compile(
            r"(?i)\b(totp|2fa|3fa|otp|код|коды|code|pin|пин)\s*(?:подтверждения|доступа|входа)?\s*[:=\-–]?\s*(\d{4,8})\b"
        ),
        r"\1 [REDACTED_CODE]",
    ),
    # JWT tokens (header.payload.signature)
    (
        re.compile(r"\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\b"),
        "[REDACTED_TOKEN]",
    ),
    # Google / OpenAI / AWS-like API keys
    (
        re.compile(r"\b(AIza[0-9A-Za-z_\-]{20,}|sk-[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16})\b"),
        "[REDACTED_KEY]",
    ),
    # Email addresses
    (
        re.compile(r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b"),
        "[REDACTED_EMAIL]",
    ),
    # Phone numbers (+7 / 8 7xx / international)
    (
        re.compile(r"(?<!\d)(?:\+?\d[\d\s\-()]{9,15}\d)(?!\d)"),
        "[REDACTED_PHONE]",
    ),
    # 12-digit IIN or 16-digit bank card numbers
    (
        re.compile(r"\b(?:\d{4}[\s\-]?){3}\d{4}\b|\b\d{12}\b"),
        "[REDACTED_ID]",
    ),
]


def sanitize_for_ai(text: str) -> tuple[str, bool]:
    """Return (sanitized_text, was_redacted)."""
    if not text:
        return text, False

    cleaned = text
    redacted = False
    for pattern, replacement in _PATTERNS:
        new_val, count = pattern.subn(replacement, cleaned)
        if count > 0:
            cleaned = new_val
            redacted = True

    return cleaned, redacted
