import enum
from typing import Literal, Optional

from pydantic import BaseModel, Field


class Language(str, enum.Enum):
    RU = "ru"
    KZ = "kz"
    EN = "en"


class ChatMessage(BaseModel):
    role: Literal["user", "model"] = Field(
        ...,
        description="Роль автора сообщения: 'user' или 'model'",
    )
    content: str = Field(..., min_length=1, max_length=4000, description="Текст сообщения")


class ChatRequest(BaseModel):
    message: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="Вопрос пользователя о проекте или запрос навигации",
        examples=["Где включить 2FA и биометрию?"],
    )
    history: list[ChatMessage] = Field(
        default_factory=list,
        max_length=20,
        description="История предыдущих сообщений для сохранения контекста диалога",
    )
    current_path: Optional[str] = Field(
        default=None,
        max_length=200,
        description="Текущий маршрут пользователя в интерфейсе (для контекстной навигации)",
    )


class SourceReference(BaseModel):
    id: str
    title: str
    source_type: Literal["guide", "course", "slot"]
    route: str
    snippet: str


class NavigationAction(BaseModel):
    label: str
    path: str
    description: str


class ChatResponse(BaseModel):
    reply: str = Field(..., description="Ответ ассистента")
    ai_generated: bool = Field(default=True, description="Явная метка, что ответ сгенерирован ИИ")
    model: str = Field(default="", description="Название используемой модели")
    sources: list[SourceReference] = Field(default_factory=list, description="Источники RAG")
    navigation: list[NavigationAction] = Field(default_factory=list, description="Рекомендованные маршруты навигации")
    insufficient_data: bool = Field(default=False, description="Недостаточно данных в базе знаний")
    service_degraded: bool = Field(default=False, description="Резервный ответ при недоступности внешнего ИИ")
    pii_redacted: bool = Field(default=False, description="Были ли скрыты чувствительные данные до отправки в ИИ")
    notice: Optional[str] = Field(default=None, description="Служебное пояснение для интерфейса")


class StructureWordsRequest(BaseModel):
    words: list[str] = Field(
        ...,
        min_length=1,
        max_length=200,
        description="Список предсказанных перчаткой слов",
        examples=[["я", "хотеть", "вода"]],
    )
    language: str = Field(
        default="ru",
        description="Целевой язык для построения фразы (ru, kz, en)",
    )


class StructureWordsResponse(BaseModel):
    sentence: str = Field(
        ...,
        description="Структурированное грамматически связное предложение",
        examples=["Я хочу пить, налейте, пожалуйста, воды."],
    )
    ai_generated: bool = Field(default=True)
    model: str = Field(default="")
    pii_redacted: bool = Field(default=False)
