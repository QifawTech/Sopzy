from datetime import datetime, timedelta, timezone
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

_IST = timezone(timedelta(hours=5, minutes=30))


def now_ist() -> datetime:
    """Return current IST time as a naive datetime (no tzinfo) so MongoDB stores it as-is."""
    return datetime.now(_IST).replace(tzinfo=None)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
    )

    mongodb_string: str = "mongodb://localhost:27017"
    database_name: str = "restaurant_application"
    jwt_secret: str = "change-me-to-a-strong-random-secret"
    fernet_key: str = "67R9c8eLORWaspyk-8n8uhvEsoLMmNGzjsqS44XE1uA="  # Fernet key (44 chars, base64-encoded 32 bytes)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    frontend_app_url: str = "http://localhost:5173"
    cors_origins: list[str] = ["*"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
