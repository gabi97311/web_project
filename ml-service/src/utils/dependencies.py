from typing import Annotated
from fastapi import Depends, Request
from src.gemini.service import GeminiService


def get_gemini_service(request: Request) -> GeminiService:
    return request.app.state.gemini_service


GeminiServiceDep = Annotated[GeminiService, Depends(get_gemini_service)]