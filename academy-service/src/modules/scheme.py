from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from src.lesssons.scheme import LessonResponse


class ModuleScheme(BaseModel):
    title: str = Field(
        ...,
        min_length=1,
        max_length=200,
        description="Module title",
        examples=["Дактиль: алфавит"],
    )


class ModuleCreate(ModuleScheme):
    course_id: UUID = Field(..., description="Course this module belongs to")
    order_index: Optional[int] = Field(
        default=None,
        ge=0,
        description="Position inside the course. If omitted, the module is appended to the end",
    )


class ModuleUpdate(BaseModel):
    title: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=200,
        description="Updated module title",
    )
    order_index: Optional[int] = Field(
        default=None,
        ge=0,
        description="Updated position inside the course",
    )

    @field_validator("title", "order_index")
    @classmethod
    def _not_null(cls, value):
        if value is None:
            raise ValueError("must not be null")
        return value


class ModuleResponse(ModuleScheme):
    id: UUID
    course_id: UUID
    order_index: int

    model_config = ConfigDict(from_attributes=True)


class ModuleDetailResponse(ModuleResponse):
    lessons: list[LessonResponse]
