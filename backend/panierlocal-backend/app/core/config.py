from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def normalize_database_url(url: str) -> str:
    """Map plain PostgreSQL URLs to the psycopg 3 driver used by this project.

    `postgresql://` and `postgres://` (the form given by Neon and Render) would make
    SQLAlchemy look for psycopg2, which is not installed.
    """
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix) :]
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    DATABASE_URL: str = "postgresql+psycopg://panierlocal:panierlocal@localhost:5432/panierlocal"
    TEST_DATABASE_URL: str | None = None

    JWT_SECRET: str = "dev-insecure-secret-change-in-production-32chars"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 120

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    ANTIGASPI_HOURS: int = 48
    ANTIGASPI_DISCOUNT_PCT: int = 40
    DELIVERY_FEE_DZD: int = 300

    LOGIN_RATE_LIMIT: int = 5
    DEFAULT_LANG: str = "fr"
    APP_NAME: str = "PanierLocal x ZADNA OS API"
    APP_VERSION: str = "1.0.0"
    APP_ENV: str = "development"
    LOG_LEVEL: str = "INFO"

    @field_validator("DATABASE_URL", "TEST_DATABASE_URL", mode="after")
    @classmethod
    def _normalize_db_urls(cls, value: str | None) -> str | None:
        return normalize_database_url(value) if value else value

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
