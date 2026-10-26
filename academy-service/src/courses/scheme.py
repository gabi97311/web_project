from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CourseScheme(BaseModel):
    title: str = Field(
        ...,
        min_length=1,
        max_length=200,
        description="Course title",
        examples=["Основы жестового языка"],
    )
    description: Optional[str] = Field(
        default=None,
        description="Detailed course description and learning objectives",
        examples=["Базовый курс по изучению дактиля и жестов с использованием умной перчатки."],
    )
    cover_url: Optional[str] = Field(
        default=None,
        max_length=512,
        description="URL to the course cover image",
        examples=["https://storage.yourservice.com/covers/intro.jpg"],
    )
    is_published: bool = Field(
        default=False,
        description="Visibility status for students",
    )


class CourseCreate(CourseScheme):
    pass


class CourseUpdate(BaseModel):
    title: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=200,
        description="Updated course title",
    )
    description: Optional[str] = Field(
        default=None,
        description="Updated course description",
    )
    cover_url: Optional[str] = Field(
        default=None,
        max_length=512,
        description="Updated cover URL",
    )
    is_published: Optional[bool] = Field(
        default=None,
        description="Updated publication status",
    )


class CourseResponse(CourseScheme):
    id: UUID
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)