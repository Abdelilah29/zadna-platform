from pathlib import Path

import pytest
from dotenv import dotenv_values

from app.core.config import Settings, normalize_database_url

pytestmark = pytest.mark.unit

ROOT = Path(__file__).resolve().parents[2]
COMPOSE_ONLY_KEYS = {"POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_DB"}


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (
            "postgresql://u:p@localhost:5432/db",
            "postgresql+psycopg://u:p@localhost:5432/db",
        ),
        (
            "postgres://u:p@host/db?sslmode=require",
            "postgresql+psycopg://u:p@host/db?sslmode=require",
        ),
        (
            "postgresql+psycopg://u:p@localhost:5432/db",
            "postgresql+psycopg://u:p@localhost:5432/db",
        ),
    ],
)
def test_normalize_database_url(raw: str, expected: str) -> None:
    assert normalize_database_url(raw) == expected


def test_env_example_matches_settings() -> None:
    values = dotenv_values(ROOT / ".env.example")
    keys = set(values) - COMPOSE_ONLY_KEYS
    fields = set(Settings.model_fields)
    assert keys <= fields, f"unknown keys in .env.example: {keys - fields}"
    assert fields <= keys, f"settings missing from .env.example: {fields - keys}"
    Settings(_env_file=ROOT / ".env.example")  # raises on any invalid value
