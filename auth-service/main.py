from fastapi import FastAPI
from contextlib import asynccontextmanager
from google import genai

from src.core.config import settings

from src.auth.router import router as auth_router

from src.core.exc_handlers import register_exception_handlers


app = FastAPI()

register_exception_handlers(app)

app.include_router(auth_router)