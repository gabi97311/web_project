from typing import Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

class RegisterScheme(BaseModel):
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
    password: str = Field(
        max_length=128,
        description="Plaintext password (will be hashed)",
        examples=["StrongP@ssw0rd!"],
    )

    @field_validator("password")
    def check_password(cls, value):
        # convert the password to a string if it is not already
        value = str(value)
        # check that the password has at least 8 characters, one uppercase letter, one lowercase letter, and one digit
        if len(value) < 8:
            raise ValueError("Password must have at least 8 characters")
        if not any(c.isupper() for c in value):
            raise ValueError("Password must have at least one uppercase letter")
        if not any(c.islower() for c in value):
            raise ValueError("Password must have at least one lowercase letter")
        if not any(c.isdigit() for c in value):
            raise ValueError("Password must have at least one digit")
        return value



class LoginScheme(BaseModel):
    username: str = Field(
        ...,
        max_length=255,
        description="Username or email address for login",
        examples=["ibragim_dev", "user@example.com"],
    )
    
    password: str = Field(
        ..., description="Plaintext user password", examples=["StrongP@ssw0rd!"]
    )


class TokenInfo(BaseModel):
    access_token: str = Field(..., description="JWT Access Token for API authorization")
    refresh_token: str = Field(
        ..., description="JWT Refresh Token to obtain new access tokens"
    )
    token_type: str = Field(default="Bearer", description="Token type")

class MessageResponse(BaseModel):
    message: str