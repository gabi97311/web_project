from datetime import datetime
from enum import StrEnum
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ApplicationStatus(StrEnum):
    SUBMITTED = "submitted"
    UNDER_REVIEW = "under_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    WITHDRAWN = "withdrawn"


class ApplicationType(StrEnum):
    GLOVE_TRAINING = "glove_training"
    INSTRUCTOR_ROLE = "instructor_role"
    CERTIFICATION = "certification"


class ApplicationCreate(BaseModel):
    applicant_name: str = Field(..., min_length=2, max_length=150)
    application_type: ApplicationType = Field(default=ApplicationType.GLOVE_TRAINING)
    course_id: Optional[UUID] = Field(default=None)
    motivation: str = Field(..., min_length=10, max_length=2000)


class ApplicationTransitionRequest(BaseModel):
    status: ApplicationStatus
    comment: Optional[str] = Field(default=None, max_length=1000)


class ApplicationResponse(BaseModel):
    id: UUID
    user_id: UUID
    applicant_name: str
    application_type: ApplicationType
    course_id: Optional[UUID]
    motivation: str
    status: ApplicationStatus
    reviewer_id: Optional[UUID]
    reviewer_comment: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
