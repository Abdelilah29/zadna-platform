import pytest
from fastapi.testclient import TestClient

from app.main import create_app

pytestmark = pytest.mark.unit


def test_health_is_at_service_root_and_needs_no_database() -> None:
    client = TestClient(create_app())
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_is_not_under_api_prefix() -> None:
    client = TestClient(create_app())
    assert client.get("/api/v1/health").status_code == 404
