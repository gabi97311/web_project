import aioboto3
from botocore.config import Config

from src.core.config import settings

s3_session = aioboto3.Session(
    region_name=settings.AWS_REGION,
    aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
    aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
)


def create_s3_client():
    custom_endpoint = getattr(settings, "S3_ENDPOINT_URL", None)
    if custom_endpoint:
        return s3_session.client(
            "s3",
            endpoint_url=custom_endpoint,
            config=Config(signature_version="s3v4"),
        )
    return s3_session.client(
        "s3",
        config=Config(
            signature_version="s3v4",
            s3={"addressing_style": "virtual"},
        ),
    )
