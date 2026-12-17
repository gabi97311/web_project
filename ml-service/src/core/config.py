from pathlib import Path
from pydantic import BaseModel
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).parent.parent.parent

# class AuthJWT(BaseModel):
#     public_key_path: Path = BASE_DIR / "certs" / "public_key.pem"
#     algorithm: str = 'ES256'

class Settings(BaseSettings): 
    app_name: str = 'ml-service'

    cors_origins: list = [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:3200',
        'http://127.0.0.1:3200',
        'https://intended-del-sees-terminal.trycloudflare.com',
    ]
    
    # auth_jwt: AuthJWT = AuthJWT()

    # REDIS_URL: str

    # Gemini
    GEMINI_API_KEY: str
    GEMINI_MODEL: str = "gemini-2.5-flash"
    AI_TIMEOUT_SEC: float = 20.0
    AI_SIMULATE_UNAVAILABLE: bool = False

    # Internal Academy API URL for live RAG course & slot indexing
    ACADEMY_API_URL: str = "http://academy-service:8001"
    
    static_dir: str = 'static'
    debug: bool = True

    COOKIE_SECURE: bool = False

    model_config = SettingsConfigDict(
            env_file= BASE_DIR / ".env",
            env_file_encoding= 'utf-8',
            extra= 'ignore'
        )
        
settings = Settings()