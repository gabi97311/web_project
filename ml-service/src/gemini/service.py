import asyncio
import logging
import re
from typing import Optional

from fastapi import HTTPException, status
from google import genai
from google.genai import types

from src.core.config import settings
from src.gemini.prompts import NLP_SMOOTHING_SYSTEM_INSTRUCTION, QOLQANAT_ASSISTANT_SYSTEM_PROMPT
from src.gemini.scheme import (
    ChatMessage,
    ChatResponse,
    NavigationAction,
    SourceReference,
    StructureWordsRequest,
    StructureWordsResponse,
)
from src.rag.privacy import sanitize_for_ai
from src.rag.retriever import HybridRagRetriever, RetrievedChunk

logger = logging.getLogger(__name__)

MIN_RAG_SCORE = 1.8
KAZAKH_CHARS_RE = re.compile(r"[әғқңөұүһіӘҒҚҢӨҰҮҺІ]")
CYRILLIC_RE = re.compile(r"[а-яА-ЯёЁ]")


def _detect_lang(text: str) -> str:
    if KAZAKH_CHARS_RE.search(text):
        return "kz"
    if CYRILLIC_RE.search(text):
        return "ru"
    return "en"


def _build_sources_and_navigation(
    chunks: list[RetrievedChunk],
) -> tuple[list[SourceReference], list[NavigationAction]]:
    sources: list[SourceReference] = []
    navigation: list[NavigationAction] = []
    seen_routes: set[str] = set()

    for item in chunks:
        doc = item.doc
        snippet = doc.content if len(doc.content) <= 220 else f"{doc.content[:217].rstrip()}…"
        sources.append(
            SourceReference(
                id=doc.id,
                title=doc.title,
                source_type=doc.source_type,  # type: ignore[arg-type]
                route=doc.route,
                snippet=snippet,
            )
        )
        if doc.route not in seen_routes and len(navigation) < 3:
            seen_routes.add(doc.route)
            navigation.append(
                NavigationAction(
                    label=doc.route_label,
                    path=doc.route,
                    description=doc.route_description,
                )
            )
    return sources, navigation


def _insufficient_data_reply(lang: str) -> tuple[str, list[NavigationAction]]:
    if lang == "kz":
        reply = (
            "Qolqanat білім базасында бұл сұрақ бойынша нақты дерек жеткіліксіз. "
            "Мен тек Qolqanat платформасы, курстар, тәжірибе слоттары, 2FA/3FA қауіпсіздігі және ақылды қолғап бойынша көмектесе аламын. "
            "Төмендегі бөлімдердің біріне өтіп көріңіз немесе сұрақты нақтылаңыз."
        )
        nav = [
            NavigationAction(label="Курстар каталогы", path="/courses", description="Ым-ишара тілі курстары"),
            NavigationAction(label="Тәжірибе және өтінімдер", path="/practice", description="Слот брондау және өтінімдер"),
            NavigationAction(label="Жоба туралы", path="/about", description="Qolqanat экожүйесі туралы"),
        ]
    elif lang == "en":
        reply = (
            "I don't have enough data in the Qolqanat knowledge base to answer that reliably. "
            "I specialize in Qolqanat courses, smart-glove practice slots, multi-stage applications, "
            "analytics, and 2FA/3FA security settings. Try clarifying your question or open one of the sections below."
        )
        nav = [
            NavigationAction(label="Browse Courses", path="/courses", description="Sign language courses and categories"),
            NavigationAction(label="Practice & Applications", path="/practice", description="Slot booking and applications"),
            NavigationAction(label="About Qolqanat", path="/about", description="Overview of the platform and smart glove"),
        ]
    else:
        reply = (
            "В базе знаний Qolqanat недостаточно данных для точного ответа на этот запрос. "
            "Я специализируюсь на платформе Qolqanat: курсах жестового языка, записи на практику, заявках, "
            "аналитике, настройке 2FA/3FA и работе умной перчатки. Попробуйте уточнить вопрос или перейдите в один из разделов ниже."
        )
        nav = [
            NavigationAction(label="Каталог курсов", path="/courses", description="Поиск курсов и категорий обучения"),
            NavigationAction(label="Практика и заявки", path="/practice", description="Бронирование слотов и подача заявок"),
            NavigationAction(label="О проекте Qolqanat", path="/about", description="Описание экосистемы и перчатки"),
        ]
    return reply, nav


def _degraded_fallback_reply(lang: str, chunks: list[RetrievedChunk]) -> tuple[str, str]:
    bullet_lines = [f"- **{c.doc.title}**: {c.doc.content}" for c in chunks[:3]]
    summary = "\n".join(bullet_lines)

    if lang == "kz":
        notice = "Сыртқы Gemini AI сервисі уақытша қолжетімсіз. Жергілікті RAG білім базасынан табылған бөлімдер көрсетілді."
        reply = f"AI-модель уақытша жауап бермей тұр, бірақ сұранысыңыз бойынша келесі мәліметтер табылды:\n\n{summary}"
    elif lang == "en":
        notice = "External Gemini AI service is temporarily unavailable. Showing grounded excerpts from the local Qolqanat knowledge base (RAG)."
        reply = f"The external AI model is temporarily unavailable, but these relevant Qolqanat sections were found:\n\n{summary}"
    else:
        notice = "Внешний AI-сервис Gemini временно недоступен. Показаны релевантные разделы из локальной базы знаний (RAG)."
        reply = f"Внешняя модель ИИ временно недоступна, но по вашему запросу найдены следующие разделы Qolqanat:\n\n{summary}"
    return reply, notice


class GeminiService:
    def __init__(
        self,
        client: Optional[genai.Client],
        model: str,
        retriever: Optional[HybridRagRetriever] = None,
    ):
        self._client = client
        self._model = model
        self._retriever = retriever or HybridRagRetriever()

    async def chat_about_project(
        self,
        message: str,
        history: list[ChatMessage] | None = None,
        current_path: Optional[str] = None,
    ) -> ChatResponse:
        # 1. Sanitize user prompt & history so passwords/codes/PII never reach external AI
        clean_message, msg_redacted = sanitize_for_ai(message)
        clean_history: list[ChatMessage] = []
        any_redacted = msg_redacted
        if history:
            for item in history:
                c_text, was_red = sanitize_for_ai(item.content)
                any_redacted = any_redacted or was_red
                clean_history.append(ChatMessage(role=item.role, content=c_text))

        lang = _detect_lang(clean_message)

        # 2. Hybrid RAG retrieval (curated guides + live courses & slots)
        # Combine last user turn with short history tail for follow-up queries like "подробнее" / "как включить?"
        retrieval_query = clean_message
        if len(clean_message.split()) <= 4 and clean_history:
            prev_user = [m.content for m in clean_history if m.role == "user"][-1:]
            if prev_user:
                retrieval_query = f"{prev_user[0]} {clean_message}"

        chunks, _ = await self._retriever.retrieve(retrieval_query, top_k=4)
        relevant = [c for c in chunks if c.score >= MIN_RAG_SCORE]

        # 3. Insufficient data scenario -> honest refusal without hallucination
        if not relevant:
            reply_text, default_nav = _insufficient_data_reply(lang)
            return ChatResponse(
                reply=reply_text,
                ai_generated=True,
                model=self._model,
                sources=[],
                navigation=default_nav,
                insufficient_data=True,
                service_degraded=False,
                pii_redacted=any_redacted,
                notice="Недостаточно данных в базе знаний Qolqanat для ответа на этот запрос."
                if lang == "ru"
                else "Insufficient data in the Qolqanat knowledge base."
                if lang == "en"
                else "Qolqanat білім базасында дерек жеткіліксіз.",
            )

        sources, navigation = _build_sources_and_navigation(relevant)

        # 4. Build grounded prompt for Gemini
        rag_blocks = "\n\n".join(
            f"[ИСТОЧНИК {idx}: {c.doc.title} | маршрут: {c.doc.route}]\n{c.doc.content}"
            for idx, c in enumerate(relevant, start=1)
        )
        page_ctx = f"\nТекущая страница пользователя: {current_path}" if current_path else ""
        augmented_system = (
            f"{QOLQANAT_ASSISTANT_SYSTEM_PROMPT}\n\n"
            f"# КОНТЕКСТ ИЗ БАЗЫ ЗНАНИЙ (RAG){page_ctx}\n{rag_blocks}\n"
        )

        contents: list[types.Content] = []
        for item in clean_history:
            contents.append(
                types.Content(
                    role=item.role,
                    parts=[types.Part.from_text(text=item.content)],
                )
            )
        contents.append(
            types.Content(
                role="user",
                parts=[types.Part.from_text(text=clean_message)],
            )
        )

        # 5. Call Gemini with timeout + graceful degraded fallback if external AI fails
        if settings.AI_SIMULATE_UNAVAILABLE or self._client is None:
            fallback_reply, notice = _degraded_fallback_reply(lang, relevant)
            return ChatResponse(
                reply=fallback_reply,
                ai_generated=False,
                model=self._model,
                sources=sources,
                navigation=navigation,
                insufficient_data=False,
                service_degraded=True,
                pii_redacted=any_redacted,
                notice=notice,
            )

        try:
            response = await asyncio.wait_for(
                self._client.aio.models.generate_content(
                    model=self._model,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=augmented_system,
                        temperature=0.3,
                        max_output_tokens=1000,
                    ),
                ),
                timeout=settings.AI_TIMEOUT_SEC,
            )
            reply_text = (response.text or "").strip()
            if not reply_text:
                raise RuntimeError("Empty AI response")

            return ChatResponse(
                reply=reply_text,
                ai_generated=True,
                model=self._model,
                sources=sources,
                navigation=navigation,
                insufficient_data=False,
                service_degraded=False,
                pii_redacted=any_redacted,
            )
        except Exception as exc:
            logger.warning("Gemini API unavailable during chat, serving RAG fallback: %s", exc)
            fallback_reply, notice = _degraded_fallback_reply(lang, relevant)
            return ChatResponse(
                reply=fallback_reply,
                ai_generated=False,
                model=self._model,
                sources=sources,
                navigation=navigation,
                insufficient_data=False,
                service_degraded=True,
                pii_redacted=any_redacted,
                notice=notice,
            )

    async def structure_sentence_from_word(self, payload: StructureWordsRequest) -> StructureWordsResponse:
        cleaned_words: list[str] = []
        any_redacted = False
        for word in payload.words:
            c_word, was_red = sanitize_for_ai(word)
            any_redacted = any_redacted or was_red
            cleaned_words.append(c_word)

        if settings.AI_SIMULATE_UNAVAILABLE or self._client is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI-сервис временно недоступен. Попробуйте повторить запрос чуть позже.",
            )

        contents = f"Слова: {cleaned_words}. Язык: {payload.language}"
        try:
            response = await asyncio.wait_for(
                self._client.aio.models.generate_content(
                    model=self._model,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=NLP_SMOOTHING_SYSTEM_INSTRUCTION,
                        temperature=0.1,
                    ),
                ),
                timeout=settings.AI_TIMEOUT_SEC,
            )
            sentence = (response.text or "").strip()
            if not sentence:
                raise RuntimeError("Empty AI sentence response")

            return StructureWordsResponse(
                sentence=sentence,
                ai_generated=True,
                model=self._model,
                pii_redacted=any_redacted,
            )
        except HTTPException:
            raise
        except Exception as exc:
            logger.warning("Gemini API unavailable during structure-sentence: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI-сервис временно недоступен. Попробуйте повторить запрос чуть позже.",
            ) from exc
