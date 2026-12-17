from fastapi import APIRouter, status

from src.gemini.scheme import (
    ChatRequest,
    ChatResponse,
    StructureWordsRequest,
    StructureWordsResponse,
)
from src.rag.knowledge_base import STATIC_KNOWLEDGE_BASE
from src.utils.dependencies import GeminiServiceDep

router = APIRouter(prefix="/gemini", tags=["Gemini AI Assistant & RAG"])


@router.get(
    "/health",
    status_code=status.HTTP_200_OK,
    summary="AI service health and RAG index status",
)
async def ai_health(gemini_service: GeminiServiceDep):
    return {
        "status": "ok",
        "model": gemini_service._model,
        "static_rag_docs": len(STATIC_KNOWLEDGE_BASE),
    }


@router.post(
    "/chat",
    response_model=ChatResponse,
    status_code=status.HTTP_200_OK,
    summary="RAG-powered AI assistant with sources, platform navigation, PII protection, and graceful fallback",
)
async def chat_with_assistant(
    payload: ChatRequest,
    gemini_service: GeminiServiceDep,
):
    return await gemini_service.chat_about_project(
        message=payload.message,
        history=payload.history,
        current_path=payload.current_path,
    )


@router.post(
    "/structure-sentence",
    response_model=StructureWordsResponse,
    status_code=status.HTTP_200_OK,
    summary="Assemble recognized sign-language words into a natural sentence",
)
async def structure_sentence(
    payload: StructureWordsRequest,
    gemini_service: GeminiServiceDep,
):
    return await gemini_service.structure_sentence_from_word(payload)
