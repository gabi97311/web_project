"""
Hybrid RAG retriever combining:
1. Curated trilingual Qolqanat platform guides (RU / KZ / EN)
2. Live published courses and practice slots fetched from academy-service (with TTL cache)
Provides grounded context chunks, source citations, and verified in-app navigation links.
"""
import asyncio
from dataclasses import dataclass
import json
import logging
import re
import time
from typing import Optional
import urllib.request

from src.core.config import settings
from src.rag.knowledge_base import KnowledgeDoc, STATIC_KNOWLEDGE_BASE

logger = logging.getLogger(__name__)

DYNAMIC_CACHE_TTL_SEC = 60.0
TOKEN_RE = re.compile(r"[a-zа-яёәғқңөұүһі0-9]+", re.IGNORECASE)
EXCHANGE_RATE_RE = re.compile(
    r"(?i)\bкурс\w*\s+(?:доллар\w*|евро|биткоин\w*|валют\w*|рубл\w*|тенге|крипт\w*|акци\w*)\b"
)

STOP_WORDS = {
    # RU
    "и", "в", "во", "на", "с", "со", "к", "по", "о", "об", "от", "до", "из", "у", "за", "для",
    "как", "что", "это", "где", "ли", "или", "но", "а", "не", "же", "бы", "мне", "мой", "моя",
    "можно", "нужно", "есть", "тут", "здесь", "про", "при", "под", "над", "еще", "ещё", "я", "вы", "мы",
    # KZ
    "және", "мен", "бен", "пен", "да", "де", "та", "те", "не", "қалай", "қайда", "бар", "жоқ", "бұл", "ол", "үшін",
    # EN
    "the", "a", "an", "is", "are", "to", "of", "in", "on", "for", "and", "or", "how", "what", "where", "can", "i", "my", "do",
}

CATEGORY_LABELS_RU = {
    "basics": "Основы",
    "dactyl": "Дактиль (алфавит)",
    "everyday": "Повседневное общение",
    "glove": "Умная перчатка",
    "pedagogy": "Сурдопедагогика",
}


@dataclass
class RetrievedChunk:
    doc: KnowledgeDoc
    score: float


def _tokenize(text: str) -> list[str]:
    return [t for t in TOKEN_RE.findall(text.lower()) if len(t) >= 2 and t not in STOP_WORDS]


class HybridRagRetriever:
    def __init__(self, academy_api_url: Optional[str] = None) -> None:
        self._academy_url = (academy_api_url or settings.ACADEMY_API_URL).rstrip("/")
        self._dynamic_docs: list[KnowledgeDoc] = []
        self._dynamic_loaded_at: float = 0.0

    def _fetch_json_sync(self, url: str) -> Optional[list | dict]:
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=3.0) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8"))
        return None

    async def _refresh_dynamic_docs(self) -> list[KnowledgeDoc]:
        now = time.monotonic()
        if now - self._dynamic_loaded_at < DYNAMIC_CACHE_TTL_SEC:
            return self._dynamic_docs

        docs: list[KnowledgeDoc] = []
        try:
            courses_data = await asyncio.to_thread(
                self._fetch_json_sync,
                f"{self._academy_url}/courses?is_published=true&limit=50",
            )
            if isinstance(courses_data, list):
                for c in courses_data:
                    cid = c.get("id")
                    title = (c.get("title") or "").strip()
                    desc = (c.get("description") or "").strip()
                    cat = c.get("category") or "basics"
                    cat_ru = CATEGORY_LABELS_RU.get(cat, cat)
                    if not cid or not title:
                        continue
                    docs.append(
                        KnowledgeDoc(
                            id=f"course-{cid}",
                            title=f"Курс: {title}",
                            source_type="course",
                            route=f"/courses/{cid}",
                            route_label=f"Открыть курс «{title}»",
                            route_description=f"Категория: {cat_ru}",
                            keywords=(
                                "курс", "курсы", "course", "учить", "обучен",
                                cat, cat_ru.lower(),
                                *_tokenize(title),
                                *_tokenize(desc)[:12],
                            ),
                            content=(
                                f"Опубликованный курс Академии Qolqanat: «{title}» "
                                f"(категория: {cat_ru}, ссылка: /courses/{cid}). "
                                f"{desc or 'Структурированная программа с модулями и видеоуроками.'}"
                            ),
                        )
                    )

            slots_data = await asyncio.to_thread(
                self._fetch_json_sync,
                f"{self._academy_url}/slots",
            )
            if isinstance(slots_data, list):
                slots = [s for s in slots_data if s.get("is_active") and (s.get("available_seats") or 0) > 0]
                if slots:
                    lines = [
                        f"- {s.get('title')} (наставник: {s.get('instructor_name')}, локация: {s.get('location')}, свободно мест: {s.get('available_seats')}/{s.get('capacity')})"
                        for s in slots[:5]
                    ]
                    docs.append(
                        KnowledgeDoc(
                            id="live-practice-slots",
                            title=f"Актуальные слоты практики ({len(slots)})",
                            source_type="slot",
                            route="/practice",
                            route_label="Забронировать слот практики",
                            route_description=f"Доступно активных слотов: {len(slots)}",
                            keywords=(
                                "слот", "практик", "запис", "брон", "свободн", "расписан",
                                "slot", "book", "тәжірибе",
                                *[tok for s in slots[:5] for tok in _tokenize(s.get("title") or "")],
                            ),
                            content="Сейчас открыты следующие практические слоты (/practice):\n" + "\n".join(lines),
                        )
                    )
        except Exception as exc:
            logger.debug("Dynamic RAG refresh skipped (academy-service unavailable): %s", exc)

        self._dynamic_docs = docs
        self._dynamic_loaded_at = now
        return self._dynamic_docs

    def _score_doc(self, query_lower: str, query_tokens: list[str], doc: KnowledgeDoc) -> float:
        if not query_tokens:
            return 0.0

        score = 0.0
        title_lower = doc.title.lower()
        content_lower = doc.content.lower()

        # Direct keyword prefix/substring matches (crucial for Russian & Kazakh morphology!)
        for kw in doc.keywords:
            kw_l = kw.lower()
            if len(kw_l) >= 3 and kw_l in query_lower:
                score += 3.0
            else:
                for tok in query_tokens:
                    if len(tok) >= 3 and (tok.startswith(kw_l) or kw_l.startswith(tok)):
                        score += 2.0
                        break

        # Token overlap with title & content
        for tok in query_tokens:
            if tok in title_lower:
                score += 2.2
            elif tok in content_lower:
                score += 0.9

        return score

    async def retrieve(self, query: str, *, top_k: int = 4) -> tuple[list[RetrievedChunk], int]:
        """Return (top_chunks, total_indexed_docs)."""
        dynamic_docs = await self._refresh_dynamic_docs()
        all_docs = [*STATIC_KNOWLEDGE_BASE, *dynamic_docs]

        # Disambiguate financial exchange rates ("курс биткоина/доллара") from LMS courses
        disambiguated = EXCHANGE_RATE_RE.sub("", query)
        query_lower = disambiguated.lower()
        query_tokens = _tokenize(disambiguated)

        scored: list[RetrievedChunk] = []
        for doc in all_docs:
            sc = self._score_doc(query_lower, query_tokens, doc)
            if sc > 0:
                scored.append(RetrievedChunk(doc=doc, score=sc))

        scored.sort(key=lambda item: (-item.score, 0 if item.doc.source_type == "course" else 1))
        return scored[:top_k], len(all_docs)
