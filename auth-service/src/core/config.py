from pydantic_settings import BaseSettings, SettingsConfigDict

class AuthJWT(BaseModel):
    private_key_file: ...
    public_key_file: ...
    algorithm: str = 'RS256'
    access_token_expire_mins: int = 15

class Settings(BaseSettings): 
    app_name: str = 'payment'
    AUTH_DATABASE_URL: str
    
    cors_origins: list = [
        'http://localhost:3000',
        'http://127.0.0.1:3000'
    ]
    
    auth_jwt: AuthJWT = AuthJWT()
    
    static_dir: str = 'static'
    debug: bool = True

    model_config = SettingsConfigDict(
            env_file=dotenv_path,
            env_file_encoding='utf-8',
            extra='ignore'
        )
        
settings = Settings()