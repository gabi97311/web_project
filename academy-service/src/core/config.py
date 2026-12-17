from pathlib import Path
from pydantic import BaseModel
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).parent.parent.parent


class AuthJWT(BaseModel):
    public_key_path: Path = BASE_DIR / "certs" / "public_key.pem"
    algorithm: str = 'ES256'


class Settings(BaseSettings):
    app_name: str = 'academy_service'
    ACADEMY_DATABASE_URL: str

    cors_origins: list = [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:3200',
        'http://127.0.0.1:3200',
    ]

    auth_jwt: AuthJWT = AuthJWT()

    static_dir: str = 'static'
    debug: bool = True

    COOKIE_SECURE: bool = False

    # --- S3 ----
    AWS_ACCESS_KEY_ID: str
    AWS_SECRET_ACCESS_KEY: str
    AWS_REGION: str
    S3_BUCKET_NAME: str

    model_config = SettingsConfigDict(
            env_file= BASE_DIR / ".env",
            env_file_encoding= 'utf-8',
            extra= 'ignore'
        )


settings = Settings()
