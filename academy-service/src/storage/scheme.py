import enum
from datetime import datetime
from pathlib import Path
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

MAX_VIDEO_SIZE = 500 * 1024 * 1024  # 500 MB
MAX_IMAGE_SIZE = 10 * 1024 * 1024   # 10 MB

UPLOAD_URL_EXPIRE_SECONDS = 900     # 15 minutes
DOWNLOAD_URL_EXPIRE_SECONDS = 3600  # 1 hour


class FileKind(enum.StrEnum):
    VIDEO = "video"
    IMAGE = "image"


class FileStatus(enum.StrEnum):
    PENDING = "pending"  # ссылка выдана, загрузка в S3 еще не подтверждена
    READY = "ready"      # файл подтвержден в S3 и готов к использованию


class AllowedVideoType(enum.StrEnum):
    MP4 = "video/mp4"
    WEBM = "video/webm"
    MOV = "video/quicktime"


class AllowedImageType(enum.StrEnum):
    JPEG = "image/jpeg"
    PNG = "image/png"
    WEBP = "image/webp"


VIDEO_TYPE_TO_EXTS: dict[AllowedVideoType, set[str]] = {
    AllowedVideoType.MP4: {".mp4"},
    AllowedVideoType.WEBM: {".webm"},
    AllowedVideoType.MOV: {".mov"},
}

IMAGE_TYPE_TO_EXTS: dict[AllowedImageType, set[str]] = {
    AllowedImageType.JPEG: {".jpg", ".jpeg"},
    AllowedImageType.PNG: {".png"},
    AllowedImageType.WEBP: {".webp"},
}


def _validate_safe_filename(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Имя файла не может быть пустым")
    if "/" in cleaned or "\\" in cleaned or ".." in cleaned:
        raise ValueError("Имя файла не должно содержать пути или '..'")
    return cleaned


class VideoUploadInitRequest(BaseModel):
    filename: str = Field(
        ...,
        min_length=1,
        max_length=255,
        description="Исходное имя видеофайла с расширением",
        examples=["lesson-letter-a.mp4"],
    )
    content_type: AllowedVideoType = Field(
        ...,
        description="MIME-тип видеофайла",
        examples=[AllowedVideoType.MP4],
    )
    size: int = Field(
        ...,
        gt=0,
        le=MAX_VIDEO_SIZE,
        description="Размер видеофайла в байтах (до 500 MB)",
        examples=[15_728_640],
    )

    @field_validator("filename")
    @classmethod
    def _validate_filename(cls, value: str) -> str:
        return _validate_safe_filename(value)

    @model_validator(mode="after")
    def _validate_extension_matches_content_type(self) -> "VideoUploadInitRequest":
        ext = Path(self.filename).suffix.lower()
        allowed_exts = VIDEO_TYPE_TO_EXTS[self.content_type]
        if ext not in allowed_exts:
            expected = ", ".join(sorted(allowed_exts))
            raise ValueError(
                f"Расширение '{ext or '(нет)'}' не соответствует content_type '{self.content_type.value}' (ожидается: {expected})"
            )
        return self


class ImageUploadInitRequest(BaseModel):
    filename: str = Field(
        ...,
        min_length=1,
        max_length=255,
        description="Исходное имя изображения с расширением",
        examples=["course-cover.webp"],
    )
    content_type: AllowedImageType = Field(
        ...,
        description="MIME-тип изображения",
        examples=[AllowedImageType.WEBP],
    )
    size: int = Field(
        ...,
        gt=0,
        le=MAX_IMAGE_SIZE,
        description="Размер изображения в байтах (до 10 MB)",
        examples=[524_288],
    )

    @field_validator("filename")
    @classmethod
    def _validate_filename(cls, value: str) -> str:
        return _validate_safe_filename(value)

    @model_validator(mode="after")
    def _validate_extension_matches_content_type(self) -> "ImageUploadInitRequest":
        ext = Path(self.filename).suffix.lower()
        allowed_exts = IMAGE_TYPE_TO_EXTS[self.content_type]
        if ext not in allowed_exts:
            expected = ", ".join(sorted(allowed_exts))
            raise ValueError(
                f"Расширение '{ext or '(нет)'}' не соответствует content_type '{self.content_type.value}' (ожидается: {expected})"
            )
        return self


class FileUploadInitResponse(BaseModel):
    file_id: UUID
    kind: FileKind
    upload_url: str
    fields: dict[str, str]
    expires_in: int


VideoUploadInitResponse = FileUploadInitResponse


class FileUrlResponse(BaseModel):
    file_id: UUID
    kind: FileKind
    url: str
    filename: str
    content_type: str
    size: int
    expires_in: int


VideoUrlResponse = FileUrlResponse


class StorageCreate(BaseModel):
    id: UUID
    owner_id: UUID
    kind: FileKind
    key: str = Field(..., min_length=1, max_length=512)
    filename: str = Field(..., min_length=1, max_length=255)
    content_type: str = Field(..., min_length=1, max_length=100)
    size: int = Field(..., gt=0)
    status: FileStatus = FileStatus.PENDING


class StorageFileResponse(BaseModel):
    id: UUID
    owner_id: UUID
    kind: FileKind
    filename: str
    content_type: str
    size: int
    status: FileStatus
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
