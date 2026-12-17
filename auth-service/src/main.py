from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.core.config import settings

from src.auth.router import router as auth_router
from src.mfa.router import router as mfa_router
from src.user.router import router as user_router
from src.email.router import router as email_router

from src.core.exc_handlers import register_exception_handlers


app = FastAPI()

register_exception_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(mfa_router)
app.include_router(user_router)
app.include_router(email_router)