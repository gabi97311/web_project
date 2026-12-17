import csv
import io
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Header, Query, Response, status

from src.user.model import UserRole
from src.user.scheme import (
    UserResponse,
    UserRoleUpdate,
    UserStatusUpdate,
    UserUpdate,
)
from src.utils.dependencies import (
    AdminOnly,
    AdminUserDep,
    CurrentUserDep,
    ServiceDep,
)

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=UserResponse, summary="Get current authenticated user")
async def get_me(current_user: CurrentUserDep):
    return current_user


@router.patch(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Update current user's profile",
)
async def update_me(
    payload: UserUpdate,
    current_user: CurrentUserDep,
    service: ServiceDep,
):
    return await service.user.update_profile(current_user, payload)


@router.get(
    "/export",
    summary="Export users list as CSV (admin only + 3FA required)",
)
async def export_users_csv(
    admin_user: AdminUserDep,
    service: ServiceDep,
    x_3fa_token: Optional[str] = Header(default=None, alias="X-3FA-Token"),
):
    await service.mfa.consume_three_fa_token(x_3fa_token, admin_user.id, "export_users")
    users = await service.user.get_users(skip=0, limit=1000)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
            "is_active",
            "is_verified",
            "totp_enabled",
            "created_at",
        ]
    )
    for u in users:
        writer.writerow(
            [
                str(u.id),
                u.username,
                u.email,
                u.first_name or "",
                u.last_name or "",
                u.role.value if hasattr(u.role, "value") else str(u.role),
                u.is_active,
                u.is_verified,
                bool(getattr(u, "totp_enabled", False)),
                u.created_at.isoformat() if u.created_at else "",
            ]
        )

    return Response(
        content=buf.getvalue().encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="qolqanat-users.csv"'},
    )


@router.get(
    "",
    response_model=list[UserResponse],
    summary="List all users (admin only)",
    dependencies=[AdminOnly],
)
async def get_users(
    service: ServiceDep,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    search: Optional[str] = Query(default=None, max_length=100),
    role: Optional[UserRole] = Query(default=None),
):
    return await service.user.get_users(skip=skip, limit=limit, search=search, role=role)


@router.patch(
    "/{user_id}/role",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Assign a role to a user (admin only + 3FA required)",
)
async def update_user_role(
    user_id: UUID,
    payload: UserRoleUpdate,
    admin_user: AdminUserDep,
    service: ServiceDep,
    x_3fa_token: Optional[str] = Header(default=None, alias="X-3FA-Token"),
):
    await service.mfa.consume_three_fa_token(x_3fa_token, admin_user.id, "change_role")
    return await service.user.update_user_role(user_id, payload.role, acting_admin=admin_user)


@router.patch(
    "/{user_id}/status",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Activate or deactivate a user account (admin only)",
)
async def update_user_status(
    user_id: UUID,
    payload: UserStatusUpdate,
    admin_user: AdminUserDep,
    service: ServiceDep,
):
    return await service.user.update_user_status(user_id, payload.is_active, acting_admin=admin_user)
