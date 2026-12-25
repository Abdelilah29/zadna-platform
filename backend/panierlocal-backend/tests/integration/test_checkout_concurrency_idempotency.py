import uuid
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.db import get_db
from app.main import create_app
from app.models.enums import MovementType, ReferenceType
from app.models.inventory import InventoryMovement, WarehouseInventory
from app.models.orders import Order
from app.services.inventory_service import apply_inventory_movement, get_or_create_inventory
from tests.conftest import auth_headers

pytestmark = pytest.mark.integration


def test_checkout_splits_sub_orders_by_supplier_and_idempotency_replays(client, db, world):
    c1 = world["users"]["customer1"]
    c1_h = auth_headers(c1)
    p_tomato = world["products"]["tomato"]
    p_oil = world["products"]["oil"]

    r1 = client.put(
        "/api/v1/cart/items",
        headers=c1_h,
        json={"product_id": str(p_tomato.id), "quantity": "2.000", "wilaya_code": 16},
    )
    assert r1.status_code == 200
    r2 = client.put(
        "/api/v1/cart/items",
        headers=c1_h,
        json={"product_id": str(p_oil.id), "quantity": "1", "wilaya_code": 16},
    )
    assert r2.status_code == 200

    r_missing = client.post(
        "/api/v1/orders",
        headers=c1_h,
        json={
            "delivery_address": "Hydra, Alger",
            "delivery_phone": "0550000009",
            "payment_method": "COD",
        },
    )
    assert r_missing.status_code == 400
    assert r_missing.json()["error"]["code"] == "BAD_REQUEST"

    idem_key = f"checkout-{uuid.uuid4()}"
    r_create = client.post(
        "/api/v1/orders",
        headers={**c1_h, "Idempotency-Key": idem_key},
        json={
            "delivery_address": "Hydra, Alger",
            "delivery_phone": "0550000009",
            "payment_method": "COD",
        },
    )
    assert r_create.status_code == 201
    body = r_create.json()
    assert len(body["sub_orders"]) == 2
    assert body["order"]["delivery_fee_dzd"] == "300.00"
    assert body["order"]["subtotal_dzd"] == "1190.00"
    assert body["order"]["total_dzd"] == "1490.00"
    assert body["order"]["delivery_code"] is not None

    r_replay = client.post(
        "/api/v1/orders",
        headers={**c1_h, "Idempotency-Key": idem_key},
        json={
            "delivery_address": "Hydra, Alger",
            "delivery_phone": "0550000009",
            "payment_method": "COD",
        },
    )
    assert r_replay.status_code == 200
    assert r_replay.json()["order"]["id"] == body["order"]["id"]

    reserve_rows = db.scalars(
        select(InventoryMovement).where(InventoryMovement.movement_type == MovementType.RESERVE)
    ).all()
    assert len(reserve_rows) == 2

    r_empty = client.post(
        "/api/v1/orders",
        headers={**c1_h, "Idempotency-Key": f"empty-{uuid.uuid4()}"},
        json={
            "delivery_address": "Hydra, Alger",
            "delivery_phone": "0550000009",
            "payment_method": "COD",
        },
    )
    assert r_empty.status_code == 409
    assert r_empty.json()["error"]["code"] == "CART_EMPTY"


def test_shortage_rolls_back_atomically_with_409(client, db, world):
    c1_h = auth_headers(world["users"]["customer1"])
    p_oil = world["products"]["oil"]

    client.put(
        "/api/v1/cart/items",
        headers=c1_h,
        json={"product_id": str(p_oil.id), "quantity": "25", "wilaya_code": 16},
    )
    res = client.post(
        "/api/v1/orders",
        headers={**c1_h, "Idempotency-Key": f"short-{uuid.uuid4()}"},
        json={
            "delivery_address": "El Biar, Alger",
            "delivery_phone": "0550000009",
            "payment_method": "COD",
        },
    )
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "INSUFFICIENT_STOCK"
    assert db.scalars(select(Order)).all() == []


def test_it06_concurrent_checkout_locks_stock_and_prevents_overselling(TestSessionLocal, db, world):
    loc_16 = world["warehouses"]["loc_16"]
    p_oil = world["products"]["oil"]
    admin = world["users"]["admin"]
    c1 = world["users"]["customer1"]
    c2 = world["users"]["customer2"]

    inv = get_or_create_inventory(db, loc_16.id, p_oil.id, lock=True)
    apply_inventory_movement(
        db=db,
        inv=inv,
        movement_type=MovementType.ADJUSTMENT,
        qty_delta=Decimal("-19.000"),
        reserved_delta=Decimal("0.000"),
        reference_type=ReferenceType.MANUAL,
        reference_id=None,
        actor_id=admin.id,
        note="Leave exactly 1 unit for IT-06",
        product_name_fr=p_oil.name_fr,
    )
    db.commit()

    def _make_client():
        app = create_app()

        def _override():
            s = TestSessionLocal()
            try:
                yield s
            finally:
                s.close()

        app.dependency_overrides[get_db] = _override
        return TestClient(app)

    for user in (c1, c2):
        with _make_client() as tc:
            r = tc.put(
                "/api/v1/cart/items",
                headers=auth_headers(user),
                json={"product_id": str(p_oil.id), "quantity": "1", "wilaya_code": 16},
            )
            assert r.status_code == 200

    def _attempt_checkout(user):
        with _make_client() as tc:
            return tc.post(
                "/api/v1/orders",
                headers={**auth_headers(user), "Idempotency-Key": f"race-{uuid.uuid4()}"},
                json={
                    "delivery_address": "Kouba, Alger",
                    "delivery_phone": user.phone,
                    "payment_method": "COD",
                },
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(_attempt_checkout, c1)
        f2 = pool.submit(_attempt_checkout, c2)
        statuses = sorted([f1.result().status_code, f2.result().status_code])

    assert statuses == [201, 409]
    db.expire_all()
    final_inv = db.scalar(
        select(WarehouseInventory).where(
            WarehouseInventory.warehouse_id == loc_16.id,
            WarehouseInventory.product_id == p_oil.id,
        )
    )
    assert final_inv is not None
    assert final_inv.available_qty == Decimal("0.000")
    assert final_inv.reserved_qty == Decimal("1.000")
