from pydantic import BaseModel, Field
from src.user.scheme import UserCreate


class RegisterScheme(UserCreate):
    pass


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
