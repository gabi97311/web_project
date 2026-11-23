from fastapi import APIRouter, status

from src.utils.dependencies import GeminiServiceDep
from src.gemini.scheme import ChatRequest, ChatResponse, StructureWordsRequest, StructureWordsResponse

router = APIRouter(prefix="/gemini", tags=["Gemini AI Assistant"])

@router.post(
    "/chat",
    response_model=ChatResponse,
    status_code=status.HTTP_200_OK,
    summary="Задать вопрос ассистенту о проекте Qolqanat",
)
async def chat_with_assistant(
    payload: ChatRequest,
    gemini_service: GeminiServiceDep,
):
    reply_text = await gemini_service.chat_about_project(
        message=payload.message,
        history=payload.history,
    )
    return ChatResponse(reply=reply_text)

@router.post("/structure-sentence", response_model=StructureWordsResponse)
async def structure_sentence(
    payload: StructureWordsRequest,
    gemini_service: GeminiServiceDep,
):
    result = await gemini_service.structure_sentence_from_word(
        payload
    )
    return StructureWordsResponse(sentence=result)