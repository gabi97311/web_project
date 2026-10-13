from fastapi import FastAPI
from contextlib import asynccontextmanager

from src.core.config import settings

from src.auth.router import router as auth_router
from src.user.router import router as user_router

from src.core.exc_handlers import register_exception_handlers


app = FastAPI()

register_exception_handlers(app)

app.include_router(auth_router)
app.include_router(user_router)