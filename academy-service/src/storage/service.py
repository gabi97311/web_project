import logging
import uuid
from pathlib import Path
from typing import Any, Optional, Sequence
from urllib.parse import quote
from uuid import UUID

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException, status

from src.core.config import settings
from src.core.exceptions import DomainValidationError, NotFoundError
from src.storage.model import Storage
from src.storage.repo import StorageRepo
from src.storage.scheme import (
    DOWNLOAD_URL_EXPIRE_SECONDS,
    MAX_IMAGE_SIZE,
    MAX_VIDEO_SIZE,
    UPLOAD_URL_EXPIRE_SECONDS,
    FileKind,
    FileStatus,
    FileUploadInitResponse,
    FileUrlResponse,
    ImageUploadInitRequest,
    StorageCreate,
    VideoUploadInitRequest,
)
from src.utils.enums.user_enum import UserRole

logger = logging.getLogger(__name__)

MAX_SIZE_BY_KIND: dict[FileKind, int] = {
    FileKind.VIDEO: MAX_VIDEO_SIZE,
    FileKind.IMAGE: MAX_IMAGE_SIZE,
}

KEY_PREFIX_BY_KIND: dict[FileKind, str] = {
    FileKind.VIDEO: "videos",
    FileKind.IMAGE: "images",
}


def _build_content_disposition(filename: str, download: bool) -> str:
    disposition = "attachment" if download else "inline"
    ascii_fallback = filename.encode("ascii", errors="ignore").decode("ascii").replace('"', "")
    if not ascii_fallback:
        ascii_fallback = "file"
    encoded_utf8 = quote(filename, safe="")
    return f'{disposition}; filename="{ascii_fallback}"; filename*=UTF-8\'\'{encoded_utf8}'


class StorageService:
    def __init__(self, repo: StorageRepo, client: Any) -> None:
        self._repo = repo
        self._client = client

    def _require_client(self) -> Any:
        if self._client is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="S3 клиент не инициализирован",
            )
        return self._client

    async def get_by_id(self, file_id: UUID) -> Storage:
        storage = await self._repo.get_by_id(file_id)
        if not storage:
            raise NotFoundError("File", file_id)
        return storage

    async def get_ready_file(
        self,
        file_id: UUID,
        expected_kind: Optional[FileKind] = None,
    ) -> Storage:
        storage = await self.get_by_id(file_id)
        if storage.status != FileStatus.READY:
            raise DomainValidationError(
                f"Файл '{file_id}' еще не подтвержден в S3 (статус: '{storage.status.value}')."
            )
        if expected_kind is not None and storage.kind != expected_kind:
            raise DomainValidationError(
                f"Ожидался файл типа '{expected_kind.value}', но передан '{storage.kind.value}'."
            )
        return storage

    async def get_my_files(
        self,
        owner_id: UUID,
        file_status: Optional[FileStatus] = None,
        kind: Optional[FileKind] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> Sequence[Storage]:
        return await self._repo.get_by_owner(
            owner_id=owner_id,
            status=file_status,
            kind=kind,
            skip=skip,
            limit=limit,
        )

    async def create_video_upload(
        self,
        payload: VideoUploadInitRequest,
        owner_id: UUID,
    ) -> FileUploadInitResponse:
        return await self._create_upload(
            kind=FileKind.VIDEO,
            filename=payload.filename,
            content_type=payload.content_type.value,
            size=payload.size,
            owner_id=owner_id,
        )

    async def create_image_upload(
        self,
        payload: ImageUploadInitRequest,
        owner_id: UUID,
    ) -> FileUploadInitResponse:
        return await self._create_upload(
            kind=FileKind.IMAGE,
            filename=payload.filename,
            content_type=payload.content_type.value,
            size=payload.size,
            owner_id=owner_id,
        )

    async def _create_upload(
        self,
        kind: FileKind,
        filename: str,
        content_type: str,
        size: int,
        owner_id: UUID,
    ) -> FileUploadInitResponse:
        s3 = self._require_client()
        file_id = uuid.uuid4()
        ext = Path(filename).suffix.lower()
        prefix = KEY_PREFIX_BY_KIND[kind]
        key = f"{prefix}/{file_id}{ext}"

        try:
            presigned = await s3.generate_presigned_post(
                Bucket=settings.S3_BUCKET_NAME,
                Key=key,
                Fields={"Content-Type": content_type},
                Conditions=[
                    {"Content-Type": content_type},
                    ["content-length-range", 1, size],
                ],
                ExpiresIn=UPLOAD_URL_EXPIRE_SECONDS,
            )
        except (ClientError, BotoCoreError) as e:
            logger.error("Failed to generate S3 presigned POST for key=%s: %s", key, e)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Не удалось сгенерировать ссылку для загрузки в S3",
            ) from e

        create_data = StorageCreate(
            id=file_id,
            owner_id=owner_id,
            kind=kind,
            key=key,
            filename=filename,
            content_type=content_type,
            size=size,
            status=FileStatus.PENDING,
        )
        await self._repo.create(create_data)

        return FileUploadInitResponse(
            file_id=file_id,
            kind=kind,
            upload_url=presigned["url"],
            fields=presigned["fields"],
            expires_in=UPLOAD_URL_EXPIRE_SECONDS,
        )

    async def confirm_upload(
        self,
        file_id: UUID,
        actor_id: UUID,
        actor_role: UserRole,
    ) -> Storage:
        s3 = self._require_client()
        storage = await self.get_by_id(file_id)
        self._ensure_owner_or_admin(storage, actor_id, actor_role)

        if storage.status == FileStatus.READY:
            return storage

        try:
            head = await s3.head_object(
                Bucket=settings.S3_BUCKET_NAME,
                Key=storage.key,
            )
        except ClientError as e:
            error_code = str(e.response.get("Error", {}).get("Code", ""))
            if error_code in {"404", "NoSuchKey", "NotFound"}:
                raise DomainValidationError(
                    "Файл еще не загружен в S3. Сначала загрузите файл по выданной ссылке."
                ) from e
            logger.error("Failed S3 head_object for key=%s: %s", storage.key, e)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Не удалось проверить загруженный файл в S3",
            ) from e
        except BotoCoreError as e:
            logger.error("Failed S3 head_object for key=%s: %s", storage.key, e)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Не удалось проверить загруженный файл в S3",
            ) from e

        actual_size = int(head.get("ContentLength", 0))
        max_size = MAX_SIZE_BY_KIND[storage.kind]
        if actual_size <= 0 or actual_size > max_size:
            raise DomainValidationError(
                f"Недопустимый размер загруженного файла ({actual_size} байт)."
            )

        return await self._repo.mark_ready(storage, actual_size=actual_size)

    async def get_file_url(
        self,
        file_id: UUID,
        download: bool = False,
    ) -> FileUrlResponse:
        s3 = self._require_client()
        storage = await self.get_ready_file(file_id)

        params = {
            "Bucket": settings.S3_BUCKET_NAME,
            "Key": storage.key,
            "ResponseContentType": storage.content_type,
            "ResponseContentDisposition": _build_content_disposition(
                storage.filename,
                download=download,
            ),
        }

        try:
            url = await s3.generate_presigned_url(
                "get_object",
                Params=params,
                ExpiresIn=DOWNLOAD_URL_EXPIRE_SECONDS,
            )
        except (ClientError, BotoCoreError) as e:
            logger.error("Failed to generate S3 presigned GET for key=%s: %s", storage.key, e)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Не удалось сгенерировать ссылку на файл",
            ) from e

        return FileUrlResponse(
            file_id=storage.id,
            kind=storage.kind,
            url=url,
            filename=storage.filename,
            content_type=storage.content_type,
            size=storage.size,
            expires_in=DOWNLOAD_URL_EXPIRE_SECONDS,
        )

    async def delete_file(
        self,
        file_id: UUID,
        actor_id: UUID,
        actor_role: UserRole,
    ) -> None:
        s3 = self._require_client()
        storage = await self.get_by_id(file_id)
        self._ensure_owner_or_admin(storage, actor_id, actor_role)

        try:
            await s3.delete_object(
                Bucket=settings.S3_BUCKET_NAME,
                Key=storage.key,
            )
        except (ClientError, BotoCoreError) as e:
            logger.error("Failed to delete S3 object key=%s: %s", storage.key, e)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Не удалось удалить файл из S3",
            ) from e

        await self._repo.delete(storage)

    @staticmethod
    def _ensure_owner_or_admin(
        storage: Storage,
        actor_id: UUID,
        actor_role: UserRole,
    ) -> None:
        if storage.owner_id != actor_id and actor_role != UserRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Недостаточно прав для управления этим файлом",
            )
