from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.core.config import settings

from src.courses.router import router as course_router
from src.modules.router import router as module_router
from src.lesssons.router import router as lesson_router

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

app.include_router(course_router)
app.include_router(module_router)
app.include_router(lesson_router)
