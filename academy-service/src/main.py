from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from src.core.config import settings

from src.courses.router import router as course_router
from src.modules.router import router as module_router
from src.lesssons.router import router as lesson_router
from src.storage.router import router as storage_router
from src.progress.router import router as progress_router
from src.applications.router import router as application_router
from src.bookings.router import router as booking_router
from src.activity.router import router as activity_router
from src.analytics.router import router as analytics_router

from src.storage.client import create_s3_client

from src.core.exc_handlers import register_exception_handlers

@asynccontextmanager
async def lifespan(app: FastAPI):
    async with create_s3_client() as s3_client:
        app.state.s3_client = s3_client
        yield

app = FastAPI(lifespan=lifespan)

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
app.include_router(storage_router)
app.include_router(progress_router)
app.include_router(application_router)
app.include_router(booking_router)
app.include_router(activity_router)
app.include_router(analytics_router)
