import pytest

from tests.conftest import auth_headers

pytestmark = pytest.mark.integration


def test_rbac_unauthenticated_wrong_role_and_admin_register_blocked(client, world):
    res = client.get("/api/v1/auth/me")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "NOT_AUTHENTICATED"

    res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Fake Admin",
            "email": "fakeadmin@demo.dz",
            "phone": "0551112233",
            "password": "Password123!",
            "role": "ADMIN",
        },
    )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "VALIDATION_ERROR"

    res = client.get("/api/v1/admin/users", headers=auth_headers(world["users"]["customer1"]))
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "FORBIDDEN"

    res = client.get("/api/v1/cart", headers=auth_headers(world["users"]["supplier1"]))
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "FORBIDDEN"

    res = client.get("/api/v1/warehouse/inventory", headers=auth_headers(world["users"]["agent"]))
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "FORBIDDEN"


def test_login_rate_limiting_sixth_attempt_returns_429(client, world):
    for _ in range(5):
        r = client.post(
            "/api/v1/auth/login",
            json={"email": "customer@demo.dz", "password": "WrongPassword!"},
        )
        assert r.status_code == 401
        assert r.json()["error"]["code"] == "INVALID_CREDENTIALS"

    r6 = client.post(
        "/api/v1/auth/login",
        json={"email": "customer@demo.dz", "password": "WrongPassword!"},
    )
    assert r6.status_code == 429
    body = r6.json()
    assert body["error"]["code"] == "RATE_LIMITED"
    assert "retry_after_seconds" in body["error"]["details"]


def test_ownership_isolation_returns_404(client, world):
    p_tomato = world["products"]["tomato"]
    r = client.patch(
        f"/api/v1/suppliers/products/{p_tomato.id}",
        headers=auth_headers(world["users"]["supplier2"]),
        json={"base_price_dzd": "999.00"},
    )
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "NOT_FOUND"

    c1_h = auth_headers(world["users"]["customer1"])
    c2_h = auth_headers(world["users"]["customer2"])
    client.put(
        "/api/v1/cart/items",
        headers=c1_h,
        json={"product_id": str(p_tomato.id), "quantity": "1.000", "wilaya_code": 16},
    )
    co = client.post(
        "/api/v1/orders",
        headers={**c1_h, "Idempotency-Key": "own-check-001"},
        json={
            "delivery_address": "Rue Didouche Mourad, Alger",
            "delivery_phone": "0550000009",
            "payment_method": "COD",
        },
    )
    assert co.status_code == 201
    order_id = co.json()["order"]["id"]

    r_other = client.get(f"/api/v1/orders/{order_id}", headers=c2_h)
    assert r_other.status_code == 404
    assert r_other.json()["error"]["code"] == "NOT_FOUND"
