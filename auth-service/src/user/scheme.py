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
    password: str = Field(
        min_length=8,
        max_length=128,
        description="Plaintext password (will be hashed)",
        examples=["StrongP@ssw0rd!"],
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
    first_name: Optional[str] = Field(default=None, max_length=100)
    last_name: Optional[str] = Field(default=None, max_length=100)
    avatar_url: Optional[str] = Field(default=None, max_length=512)
