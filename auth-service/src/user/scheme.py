from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from src.utils.enums.user_enum import UserRole


class UserScheme(BaseModel):
    username: str = Field(
        min_length=3,
        max_length=50,
        description="Unique username",
        examples=["ibragim_dev"],
    )
    email: EmailStr = Field(
        max_length=255, description="User email address", examples=["user@example.com"]
    )
    first_name: Optional[str] = Field(
        default=None, max_length=100, description="First name"
    )
    last_name: Optional[str] = Field(
        default=None, max_length=100, description="Last name"
    )
    avatar_url: Optional[str] = Field(
        default=None, max_length=512, description="Profile avatar URL"
    )


class UserCreate(UserScheme):
    hashed_password: str = Field(
        min_length=8,
        max_length=128,
    )


class UserResponse(UserScheme):
    id: UUID
    role: UserRole
    is_active: bool
    is_verified: bool
    totp_enabled: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @field_validator("totp_enabled", mode="before")
    @classmethod
    def coerce_totp_enabled(cls, value):
        return bool(value)


class UserGoogleAuth(BaseModel):
    token: str = Field(..., description="ID token from Google Sign-In SDK")


class UserUpdate(BaseModel):
    """Схема для частичного обновления профиля самим пользователем."""

    username: Optional[str] = Field(
        default=None,
        min_length=3,
        max_length=50,
        description="Уникальный логин пользователя",
    )
    first_name: Optional[str] = Field(
        default=None,
        max_length=100,
        description="Имя",
    )
    last_name: Optional[str] = Field(
        default=None,
        max_length=100,
        description="Фамилия",
    )
    avatar_url: Optional[str] = Field(
        default=None,
        max_length=512,
        description="Ссылка на аватар",
    )

    model_config = ConfigDict(
        from_attributes=True,
        extra="forbid",  # Запрещает передачу неуказанных полей (например, role, is_verified, is_active)
        str_strip_whitespace=True,
    )

    @field_validator("first_name", "last_name", "avatar_url", mode="before")
    @classmethod
    def empty_string_to_none(cls, value):
        if isinstance(value, str) and value.strip() == "":
            return None
        return value

    @field_validator("avatar_url")
    @classmethod
    def validate_avatar_url(cls, value: Optional[str]) -> Optional[str]:
        if value is not None and not (value.startswith("http://") or value.startswith("https://")):
            raise ValueError("Avatar URL must start with http:// or https://")
        return value


class UserRoleUpdate(BaseModel):
    """Схема смены роли пользователя администратором."""

    role: UserRole

    model_config = ConfigDict(extra="forbid")


class UserStatusUpdate(BaseModel):
    """Схема активации/деактивации пользователя администратором."""

    is_active: bool

    model_config = ConfigDict(extra="forbid")


class UserAdminUpdate(UserUpdate):
    """Схема для обновления пользователя администратором (с правами на роли и флаги)."""

    role: Optional[UserRole] = None
    is_active: Optional[bool] = None
    is_verified: Optional[bool] = None