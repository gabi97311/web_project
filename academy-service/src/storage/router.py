from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status

from src.storage.scheme import (
    FileKind,
    FileStatus,
    FileUploadInitResponse,
    FileUrlResponse,
    ImageUploadInitRequest,
    StorageFileResponse,
    VideoUploadInitRequest,
)
from src.utils.dependencies import (
    CurrentUser,
    ServiceDep,
    StaffOnly,
    get_current_user,
)

router = APIRouter(prefix="/storage", tags=["Storage"])


@router.post(
    "/videos/uploads",
    response_model=FileUploadInitResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Инициализировать загрузку видео в S3 (получить presigned POST)",
)
async def create_video_upload(
    payload: VideoUploadInitRequest,
    service: ServiceDep,
    current_user: CurrentUser = StaffOnly,
):
    return await service.storage.create_video_upload(
        payload=payload,
        owner_id=current_user.id,
    )


@router.post(
    "/images/uploads",
    response_model=FileUploadInitResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Инициализировать загрузку фото в S3 (получить presigned POST)",
)
async def create_image_upload(
    payload: ImageUploadInitRequest,
    service: ServiceDep,
    current_user: CurrentUser = StaffOnly,
):
    return await service.storage.create_image_upload(
        payload=payload,
        owner_id=current_user.id,
    )


@router.post(
    "/files/{file_id}/confirm",
    response_model=StorageFileResponse,
    status_code=status.HTTP_200_OK,
    summary="Подтвердить завершение загрузки файла (видео или фото) в S3",
)
async def confirm_upload(
    file_id: UUID,
    service: ServiceDep,
    current_user: CurrentUser = StaffOnly,
):
    return await service.storage.confirm_upload(
        file_id=file_id,
        actor_id=current_user.id,
        actor_role=current_user.role,
    )


@router.get(
    "/files/{file_id}/url",
    response_model=FileUrlResponse,
    status_code=status.HTTP_200_OK,
    summary="Получить временную ссылку на просмотр или скачивание файла (видео или фото) из S3",
)
async def get_file_url(
    file_id: UUID,
    service: ServiceDep,
    download: bool = Query(
        default=False,
        description="True — ссылка с Content-Disposition: attachment для скачивания, False — inline для просмотра",
    ),
    _: CurrentUser = Depends(get_current_user),
):
    return await service.storage.get_file_url(file_id=file_id, download=download)


@router.get(
    "/files",
    response_model=list[StorageFileResponse],
    status_code=status.HTTP_200_OK,
    summary="Получить список загруженных текущим сотрудником файлов",
)
async def get_my_files(
    service: ServiceDep,
    file_status: Optional[FileStatus] = Query(default=None, alias="status"),
    kind: Optional[FileKind] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: CurrentUser = StaffOnly,
):
    return await service.storage.get_my_files(
        owner_id=current_user.id,
        file_status=file_status,
        kind=kind,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/files/{file_id}",
    response_model=StorageFileResponse,
    status_code=status.HTTP_200_OK,
    summary="Получить метаданные файла",
)
async def get_file(
    file_id: UUID,
    service: ServiceDep,
    _: CurrentUser = Depends(get_current_user),
):
    return await service.storage.get_by_id(file_id)


@router.delete(
    "/files/{file_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Удалить файл (видео или фото) из S3 и базы данных",
)
async def delete_file(
    file_id: UUID,
    service: ServiceDep,
    current_user: CurrentUser = StaffOnly,
):
    await service.storage.delete_file(
        file_id=file_id,
        actor_id=current_user.id,
        actor_role=current_user.role,
    )
