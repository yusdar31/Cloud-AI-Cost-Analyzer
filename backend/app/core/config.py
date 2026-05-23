from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "demo"
    app_name: str = "CloudCost AI Advisor"
    database_url: str = "postgresql+psycopg://cloudcost:cloudcost@postgres:5432/cloudcost"
    api_base_url: str = "http://backend:8000/api/v1"
    frontend_origin: str = "http://localhost:3000"
    use_demo_data: bool = True
    aws_region: str = "ap-southeast-1"
    aws_include_all_regions: bool = True
    aws_regions: str | None = None
    aws_access_key_id: str | None = None
    aws_secret_access_key: str | None = None
    aws_session_token: str | None = None
    openai_api_key: str | None = None
    openai_api_base: str = "https://api.openai.com/v1" # Added by Antigravity - Custom AI Provider
    openai_model: str = "gpt-5"
    telegram_bot_token: str | None = None
    telegram_chat_id: str | None = None
    collection_cron: str = "0 6 * * *"
    daily_digest_cron: str = "0 8 * * *"
    cost_spike_threshold: float = 20.0
    master_encryption_key: str = "MTIzNDU2Nzg5MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTI=" # Default base64url encoded 32-byte key

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
