from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from google import genai

from src.gemini.service import GeminiService
from src.core.config import settings
from src.gemini.router import router as gemini_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    api_key = (settings.GEMINI_API_KEY or "").strip()
    client = genai.Client(api_key=api_key) if api_key and not api_key.startswith("CHANGE_ME") else None
    app.state.genai_client = client
    app.state.gemini_service = GeminiService(client=client, model=settings.GEMINI_MODEL)

    yield

    if client is not None:
        await client.aio.aclose()

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(gemini_router)