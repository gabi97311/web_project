from pydantic import BaseModel, EmailStr, Field


class RequestCodeScheme(BaseModel):
    email: EmailStr = Field(
        ...,
        description="User email for verification",
        examples=["user@example.com"],
    )


class VerifyCodeScheme(BaseModel):
    email: EmailStr = Field(
        ...,
        description="User email",
        examples=["user@example.com"],
    )
    code: str = Field(
        ...,
        min_length=6,
        max_length=6,
        description="6-digit verification code",
        examples=["492018"],
    )