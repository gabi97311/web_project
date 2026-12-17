from pathlib import Path
from pydantic import BaseModel
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).parent.parent.parent

class AuthJWT(BaseModel):
    private_key_path: Path = BASE_DIR / "certs" / "private_key.pem" 
    public_key_path: Path = BASE_DIR / "certs" / "public_key.pem"
    algorithm: str = 'ES256'
    access_token_expire_mins: int = 15
    refresh_token_expire_days: int = 30


class Settings(BaseSettings): 
    app_name: str = 'auth_service'
    AUTH_DATABASE_URL: str
    
    cors_origins: list = [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:3200',
        'http://127.0.0.1:3200',
    ]
    
    auth_jwt: AuthJWT = AuthJWT()

    REDIS_URL: str

    # ---- Email ----
    MAIL_USERNAME: str
    MAIL_PASSWORD: str
    MAIL_FROM: str
    MAIL_FROM_NAME: str
    MAIL_PORT: int = 587
    MAIL_SERVER: str = "smtp.gmail.com"
    MAIL_STARTTLS: bool = True
    MAIL_SSL_TLS: bool = False
    
    static_dir: str = 'static'
    debug: bool = True

    COOKIE_SECURE: bool = False

    # ---- Security / Login Rate Limit ----
    LOGIN_RATE_LIMIT_MAX_ATTEMPTS: int = 5
    LOGIN_RATE_LIMIT_WINDOW_SEC: int = 300

    # ---- MFA (2FA TOTP & 3FA WebAuthn) ----
    TOTP_ISSUER: str = "Qolqanat"
    WEBAUTHN_RP_NAME: str = "Qolqanat"
    WEBAUTHN_RP_ID: str = "localhost"
    WEBAUTHN_ORIGINS: list[str] = [
        "http://localhost:3200",
        "http://localhost:3000",
        "http://127.0.0.1:3200",
        "http://127.0.0.1:3000",
    ]

    model_config = SettingsConfigDict(
            env_file= BASE_DIR / ".env",
            env_file_encoding= 'utf-8',
            extra= 'ignore'
        )
        
settings = Settings()