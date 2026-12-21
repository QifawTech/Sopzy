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
    voice_agent_api_token: str = ""
    fernet_key: str = "67R9c8eLORWaspyk-8n8uhvEsoLMmNGzjsqS44XE1uA="  # Fernet key (44 chars, base64-encoded 32 bytes)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    frontend_app_url: str = "http://localhost:5173"
    cors_origins: list[str] = ["*"]
    menu_images_bucket: str = "restaurant-app-menu-files-053672718028"
    aws_region: str = "ap-south-2"
    # PhonePe TSP (partner). Sandbox creds in local .env only, never code.
    # Production values live in ECS task definition, never in files.
    phonepe_tsp_base: str = "https://api-preprod.phonepe.com/apis/pg-sandbox"
    phonepe_tsp_client_id: str = ""
    phonepe_tsp_client_version: int = 1
    phonepe_tsp_client_secret: str = ""
    phonepe_tsp_platform_mid: str = ""
    # Multi-store routing. OSRM demo is fine for dev; set a self-hosted URL
    # in production. Google wins when its key is present.
    osrm_base_url: str = "https://router.project-osrm.org"
    google_maps_api_key: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
