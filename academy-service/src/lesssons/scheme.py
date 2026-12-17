from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class LessonScheme(BaseModel):
    title: str = Field(
        ...,
        min_length=1,
        max_length=200,
        description="Lesson title",
        examples=["Буква А"],
    )
    content: Optional[str] = Field(
        default=None,
        description="Lesson text content",
    )
    video_file_id: Optional[UUID] = Field(
        default=None,
        description="ID загруженного видеофайла в Storage",
    )
    video_url: Optional[str] = Field(
        default=None,
        max_length=512,
        description="URL of the demo video",
        examples=["https://storage.yourservice.com/videos/a.mp4"],
    )
    target_gesture: Optional[str] = Field(
        default=None,
        max_length=100,
        description="Gesture the student has to perform with the glove (for interactive lessons)",
        examples=["A"],
    )
    is_interactive: bool = Field(
        default=False,
        description="Whether the lesson requires the smart glove",
    )


class LessonCreate(LessonScheme):
    module_id: UUID = Field(..., description="Module this lesson belongs to")
    order_index: Optional[int] = Field(
        default=None,
        ge=0,
        description="Position inside the module. If omitted, the lesson is appended to the end",
    )


class LessonUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    content: Optional[str] = Field(default=None)
    video_file_id: Optional[UUID] = Field(default=None)
    video_url: Optional[str] = Field(default=None, max_length=512)
    target_gesture: Optional[str] = Field(default=None, max_length=100)
    is_interactive: Optional[bool] = Field(default=None)
    order_index: Optional[int] = Field(default=None, ge=0)

    @field_validator("title", "is_interactive", "order_index")
    @classmethod
    def _not_null(cls, value):
        # NOT NULL columns; content / video_file_id / video_url / target_gesture may be cleared with null
        if value is None:
            raise ValueError("must not be null")
        return value


class LessonMediaCreate(BaseModel):
    media_type: str = Field(
        default="image",
        min_length=1,
        max_length=50,
        description="Kind of media attached to the lesson",
        examples=["image", "video"],
    )
    file_id: Optional[UUID] = Field(
        default=None,
        description="ID загруженного файла (фото или видео) в Storage",
    )
    media_url: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=512,
        description="URL of the media file",
        examples=["https://storage.yourservice.com/lessons/a-hand.png"],
    )

    @model_validator(mode="after")
    def _require_source(self) -> "LessonMediaCreate":
        if self.file_id is None and self.media_url is None:
            raise ValueError("Необходимо указать либо file_id, либо media_url")
        return self


class LessonMediaResponse(LessonMediaCreate):
    id: UUID
    lesson_id: UUID

    model_config = ConfigDict(from_attributes=True)


class LessonResponse(LessonScheme):
    id: UUID
    module_id: UUID
    order_index: int

    model_config = ConfigDict(from_attributes=True)


class LessonDetailResponse(LessonResponse):
    media: list[LessonMediaResponse]


class CsvRowError(BaseModel):
    row_number: int
    title: Optional[str] = None
    errors: list[str]


class LessonImportReport(BaseModel):
    total_rows: int
    imported_count: int
    failed_count: int
    imported_lessons: list[LessonResponse]
    row_errors: list[CsvRowError]
