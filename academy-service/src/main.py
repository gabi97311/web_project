from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.courses.router import router as course_router
from src.core.config import settings

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(course_router)