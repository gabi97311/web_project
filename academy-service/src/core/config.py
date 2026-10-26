from pathlib import Path
from pydantic import BaseModel
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).parent.parent.parent

class Settings(BaseSettings):
    app_name:str = 'academy_service'
    ACADEMY_DATABASE_URL: str

    cors_origins: list = [
            'http://localhost:3000',
            'http://127.0.0.1:3000'
        ]

    static_dir: str = 'static'
    debug: bool = True
    
    COOKIE_SECURE: bool = False

    model_config = SettingsConfigDict(
            env_file= BASE_DIR / ".env",
            env_file_encoding= 'utf-8',
            extra= 'ignore'
        )
            
settings = Settings()