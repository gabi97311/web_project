from typing import Literal
from pydantic import BaseModel, Field
import enum

class Language(str, enum.Enum):
    RU = 'ru'
    KZ = 'kz'
    EN = 'en'


class ChatMessage(BaseModel):
    role: Literal["user", "model"] = Field(
        ...,
        description="Роль автора сообщения: 'user' или 'model'",
    )
    content: str = Field(..., min_length=1, description="Текст сообщения")

class ChatRequest(BaseModel):
    message: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="Вопрос пользователя о проекте",
        examples=["Что такое проект Qolqanat и как работает перчатка?"],
    )
    history: list[ChatMessage] = Field(
        default_factory=list,
        description="История предыдущих сообщений для сохранения контекста диалога",
    )

class ChatResponse(BaseModel):
    reply: str = Field(..., description="Ответ ассистента")


class StructureWordsRequest(BaseModel):
    words: list[str] = Field(
        ...,
        min_length=1,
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