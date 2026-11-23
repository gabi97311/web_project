from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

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
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserGoogleAuth(BaseModel):
    token: str = Field(..., description="ID token from Google Sign-In SDK")


class UserUpdate(BaseModel):
    """Схема для частичного обновления профиля самим пользователем."""

    username: Optional[str] = Field(
        default=None, 
        min_length=3, 
        max_length=50, 
        description="Уникальный логин пользователя"
    )
    email: Optional[EmailStr] = Field(
        default=None, 
        description="Электронная почта"
    )
    first_name: Optional[str] = Field(
        default=None, 
        max_length=100, 
        description="Имя"
    )
    last_name: Optional[str] = Field(
        default=None, 
        max_length=100, 
        description="Фамилия"
    )
    avatar_url: Optional[str] = Field(
        default=None, 
        max_length=512, 
        description="Ссылка на аватар"
    )

    model_config = ConfigDict(
        from_attributes=True,
        extra="forbid",  # Запрещает передачу неуказанных полей (например, попытку подсунуть role)
        str_strip_whitespace=True,
    )

    is_verified: Optional[bool] = None


class UserAdminUpdate(UserUpdate):
    """Схема для обновления пользователя администратором (с правами на роли и флаги)."""

    role: Optional[UserRole] = None
    is_active: Optional[bool] = None