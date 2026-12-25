import uuid
from decimal import Decimal

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app.models.enums import MovementType
from app.models.inventory import InventoryMovement
from app.services.inventory_service import reconcile_inventory_ledger
from tests.conftest import auth_headers

pytestmark = pytest.mark.integration


def test_full_delivery_workflow_sale_out_and_it12_ledger_reconciliation(client, db, world):
    c1 = world["users"]["customer1"]
    s1 = world["users"]["supplier1"]
    loc_mgr = world["users"]["loc_mgr"]
    agent = world["users"]["agent"]
    loc_16 = world["warehouses"]["loc_16"]
    p_tomato = world["products"]["tomato"]

    client.put(
        "/api/v1/cart/items",
        headers=auth_headers(c1),
        json={"product_id": str(p_tomato.id), "quantity": "3.000", "wilaya_code": 16},
    )
    co = client.post(
        "/api/v1/orders",
        headers={**auth_headers(c1), "Idempotency-Key": f"deliv-{uuid.uuid4()}"},
        json={
            "delivery_address": "Birkhadem, Alger",
            "delivery_phone": c1.phone,
            "payment_method": "COD",
        },
    )
    assert co.status_code == 201
    order_id = co.json()["order"]["id"]
    delivery_code = co.json()["order"]["delivery_code"]
    sub_id = co.json()["sub_orders"][0]["id"]

    assert (
        client.post(
            f"/api/v1/sub-orders/{sub_id}/transitions",
            headers=auth_headers(s1),
            json={"to_status": "CONFIRMED"},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/sub-orders/{sub_id}/transitions",
            headers=auth_headers(loc_mgr),
            json={"to_status": "PREPARING"},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/sub-orders/{sub_id}/transitions",
            headers=auth_headers(loc_mgr),
            json={"to_status": "READY"},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/orders/{order_id}/assign-agent",
            headers=auth_headers(loc_mgr),
            json={"delivery_agent_id": str(agent.id)},
        ).status_code
        == 200
    )
    assert (
        client.post(f"/api/v1/deliveries/{order_id}/start", headers=auth_headers(agent)).status_code
        == 200
    )

    r_bad = client.post(
        f"/api/v1/deliveries/{order_id}/confirm",
        headers=auth_headers(agent),
        json={"delivery_code": "000000"},
    )
    assert r_bad.status_code == 422
    assert r_bad.json()["error"]["code"] == "INVALID_DELIVERY_CODE"

    r_ok = client.post(
        f"/api/v1/deliveries/{order_id}/confirm",
        headers=auth_headers(agent),
        json={"delivery_code": delivery_code},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["status"] == "DELIVERED"

    sale_out = db.scalars(
        select(InventoryMovement).where(InventoryMovement.movement_type == MovementType.SALE_OUT)
    ).all()
    assert len(sale_out) == 1
    assert sale_out[0].reserved_delta == Decimal("-3.000")

    rec = reconcile_inventory_ledger(db, loc_16.id, p_tomato.id)
    assert rec["ok"] is True
    assert rec["available_qty"] == Decimal("47.000")
    assert rec["reserved_qty"] == Decimal("0.000")

    with pytest.raises(DBAPIError):
        db.execute(text("UPDATE inventory_movements SET note = 'tampered'"))
    db.rollback()
    with pytest.raises(DBAPIError):
        db.execute(text("DELETE FROM inventory_movements"))
    db.rollback()


def test_order_cancellation_and_admin_force_cancel_release_reserved_stock(client, db, world):
    c1 = world["users"]["customer1"]
    s1 = world["users"]["supplier1"]
    admin = world["users"]["admin"]
    loc_16 = world["warehouses"]["loc_16"]
    p_oil = world["products"]["oil"]

    client.put(
        "/api/v1/cart/items",
        headers=auth_headers(c1),
        json={"product_id": str(p_oil.id), "quantity": "4", "wilaya_code": 16},
    )
    co1 = client.post(
        "/api/v1/orders",
        headers={**auth_headers(c1), "Idempotency-Key": f"cancel-{uuid.uuid4()}"},
        json={
            "delivery_address": "Bab Ezzouar, Alger",
            "delivery_phone": c1.phone,
            "payment_method": "COD",
        },
    )
    assert co1.status_code == 201
    sub1_id = co1.json()["sub_orders"][0]["id"]
    assert (
        client.post(
            f"/api/v1/sub-orders/{sub1_id}/transitions",
            headers=auth_headers(c1),
            json={"to_status": "CANCELLED", "reason": "Changed mind"},
        ).status_code
        == 200
    )

    rec1 = reconcile_inventory_ledger(db, loc_16.id, p_oil.id)
    assert (
        rec1["ok"] is True
        and rec1["available_qty"] == Decimal("20.000")
        and rec1["reserved_qty"] == Decimal("0.000")
    )

    client.put(
        "/api/v1/cart/items",
        headers=auth_headers(c1),
        json={
            "product_id": str(world["products"]["tomato"].id),
            "quantity": "5.000",
            "wilaya_code": 16,
        },
    )
    co2 = client.post(
        "/api/v1/orders",
        headers={**auth_headers(c1), "Idempotency-Key": f"fcancel-{uuid.uuid4()}"},
        json={
            "delivery_address": "Bab Ezzouar, Alger",
            "delivery_phone": c1.phone,
            "payment_method": "COD",
        },
    )
    assert co2.status_code == 201
    order2_id = co2.json()["order"]["id"]
    sub2_id = co2.json()["sub_orders"][0]["id"]
    client.post(
        f"/api/v1/sub-orders/{sub2_id}/transitions",
        headers=auth_headers(s1),
        json={"to_status": "CONFIRMED"},
    )

    r_fc = client.post(
        f"/api/v1/admin/orders/{order2_id}/force-cancel",
        headers=auth_headers(admin),
        json={"reason": "Customer requested cancellation"},
    )
    assert r_fc.status_code == 200
    assert r_fc.json()["status"] == "CANCELLED"

    rec2 = reconcile_inventory_ledger(db, loc_16.id, world["products"]["tomato"].id)
    assert (
        rec2["ok"] is True
        and rec2["available_qty"] == Decimal("50.000")
        and rec2["reserved_qty"] == Decimal("0.000")
    )
