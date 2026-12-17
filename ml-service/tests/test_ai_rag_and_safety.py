"""
Automated tests for Step 6 (ml-service AI + RAG + Navigation + PII protection + Failure handling):
1. PII / secret sanitizer redacts passwords, TOTP codes, tokens, API keys, emails, phones, IDs.
2. Normal query: RAG retrieves matching docs, Gemini returns grounded answer + sources + navigation.
3. Complex/incomplete follow-up query: uses history + RAG to provide navigation links.
4. Insufficient data / off-topic query: honest refusal without hallucination (insufficient_data=True).
5. AI service unavailable: /gemini/chat serves graceful RAG fallback (service_degraded=True),
   and /gemini/structure-sentence returns 503 Service Unavailable.
"""
import os
import sys
import types as pytypes

os.environ.setdefault("GEMINI_API_KEY", "test-key")
os.environ.setdefault("GEMINI_MODEL", "gemini-2.5-flash")

# Allow running unit tests locally even if google-genai isn't installed in a helper venv
if "google" not in sys.modules:
    try:
        import google.genai  # noqa: F401
    except ImportError:
        google_mod = pytypes.ModuleType("google")
        genai_mod = pytypes.ModuleType("google.genai")
        genai_types = pytypes.ModuleType("google.genai.types")

        class _Part:
            @staticmethod
            def from_text(text: str):
                return {"text": text}

        class _Content:
            def __init__(self, role: str, parts: list):
                self.role = role
                self.parts = parts

        class _Config:
            def __init__(self, **kwargs):
                self.kwargs = kwargs

        class _Client:
            pass

        genai_types.Part = _Part
        genai_types.Content = _Content
        genai_types.GenerateContentConfig = _Config
        genai_mod.Client = _Client
        genai_mod.types = genai_types
        google_mod.genai = genai_mod
        sys.modules["google"] = google_mod
        sys.modules["google.genai"] = genai_mod
        sys.modules["google.genai.types"] = genai_types

import pytest
from httpx import ASGITransport, AsyncClient

from src.gemini.service import GeminiService
from src.main import app
from src.rag.privacy import sanitize_for_ai
from src.rag.retriever import HybridRagRetriever


class _FakeResponse:
    def __init__(self, text: str) -> None:
        self.text = text


class _FakeModels:
    def __init__(self, reply: str = "", should_fail: bool = False) -> None:
        self.reply = reply
        self.should_fail = should_fail
        self.calls: list[dict] = []

    async def generate_content(self, *, model, contents, config):
        self.calls.append({"model": model, "contents": contents, "config": config})
        if self.should_fail:
            raise RuntimeError("Upstream Gemini 503 Unavailable")
        return _FakeResponse(self.reply)


class _FakeGenAIClient:
    def __init__(self, reply: str = "", should_fail: bool = False) -> None:
        self.models = _FakeModels(reply=reply, should_fail=should_fail)
        self.aio = pytypes.SimpleNamespace(models=self.models)


class _OfflineRetriever(HybridRagRetriever):
    """Avoids external HTTP calls to academy-service during isolated unit tests."""

    async def _refresh_dynamic_docs(self):
        return []


def test_pii_sanitizer_redacts_secrets_and_personal_data():
    raw = (
        "Мой пароль: MySecret123, TOTP код 482910, почта user@example.com, "
        "телефон +7 701 555 44 33, ключ AIzaSyDummyKey1234567890123456, ИИН 990101300123"
    )
    cleaned, redacted = sanitize_for_ai(raw)
    assert redacted is True
    assert "MySecret123" not in cleaned
    assert "482910" not in cleaned
    assert "user@example.com" not in cleaned
    assert "701 555 44 33" not in cleaned
    assert "AIzaSyDummyKey" not in cleaned
    assert "990101300123" not in cleaned
    assert "[REDACTED_PASSWORD]" in cleaned
    assert "[REDACTED_CODE]" in cleaned
    assert "[REDACTED_EMAIL]" in cleaned

    safe, safe_redacted = sanitize_for_ai("Где найти курс по дактилю?")
    assert safe_redacted is False
    assert safe == "Где найти курс по дактилю?"


@pytest.mark.asyncio
async def test_rag_normal_query_returns_sources_navigation_and_redacts_pii():
    fake_client = _FakeGenAIClient(
        reply="Включите 2FA и зарегистрируйте биометрию в разделе Профиль → Безопасность."
    )
    app.state.gemini_service = GeminiService(
        client=fake_client,
        model="gemini-2.5-flash",
        retriever=_OfflineRetriever(),
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/gemini/chat",
            json={
                "message": "Где настроить 2FA и биометрию? Мой пароль: SecretPassword1!",
                "history": [],
            },
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["ai_generated"] is True
    assert data["insufficient_data"] is False
    assert data["service_degraded"] is False
    assert data["pii_redacted"] is True
    assert any(s["id"] == "kb-security-mfa" for s in data["sources"])
    assert any(n["path"] == "/profile?tab=security" for n in data["navigation"])

    # Verify the raw password NEVER reached the mocked Gemini client
    sent_contents = fake_client.models.calls[0]["contents"]
    sent_text = str(sent_contents[-1].parts)
    assert "SecretPassword1!" not in sent_text
    assert "[REDACTED_PASSWORD]" in sent_text


@pytest.mark.asyncio
async def test_rag_incomplete_followup_uses_history_for_navigation():
    fake_client = _FakeGenAIClient(
        reply="Слоты практики находятся в разделе /practice. Выберите свободное время и нажмите «Забронировать слот»."
    )
    app.state.gemini_service = GeminiService(
        client=fake_client,
        model="gemini-2.5-flash",
        retriever=_OfflineRetriever(),
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/gemini/chat",
            json={
                "message": "подробнее",
                "history": [
                    {"role": "user", "content": "Как забронировать слот практики с перчаткой?"},
                    {"role": "model", "content": "Перейдите в раздел Практика."},
                ],
            },
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["insufficient_data"] is False
    assert any(n["path"] == "/practice" for n in data["navigation"])


@pytest.mark.asyncio
async def test_insufficient_data_returns_honest_refusal_without_calling_gemini():
    fake_client = _FakeGenAIClient(reply="Should not be called")
    app.state.gemini_service = GeminiService(
        client=fake_client,
        model="gemini-2.5-flash",
        retriever=_OfflineRetriever(),
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/gemini/chat",
            json={"message": "Какая завтра погода на Марсе и курс биткоина?"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["insufficient_data"] is True
    assert len(data["sources"]) == 0
    assert len(data["navigation"]) > 0
    assert len(fake_client.models.calls) == 0


@pytest.mark.asyncio
async def test_gemini_unavailable_graceful_fallback_and_503():
    failing_client = _FakeGenAIClient(should_fail=True)
    app.state.gemini_service = GeminiService(
        client=failing_client,
        model="gemini-2.5-flash",
        retriever=_OfflineRetriever(),
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Chat degrades gracefully to grounded local RAG snippets + navigation
        chat_resp = await client.post(
            "/gemini/chat",
            json={"message": "Как работает массовый импорт CSV в Студии?"},
        )
        assert chat_resp.status_code == 200
        chat_data = chat_resp.json()
        assert chat_data["service_degraded"] is True
        assert chat_data["ai_generated"] is False
        assert chat_data["notice"]
        assert any(n["path"] == "/studio" for n in chat_data["navigation"])

        # Structure-sentence returns clean 503 Service Unavailable
        words_resp = await client.post(
            "/gemini/structure-sentence",
            json={"words": ["я", "хотеть", "вода"], "language": "ru"},
        )
        assert words_resp.status_code == 503
