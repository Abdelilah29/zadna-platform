from decimal import Decimal

import pytest

from app.services.inventory_service import reconcile_inventory_ledger
from tests.conftest import auth_headers

pytestmark = pytest.mark.integration


def test_supply_request_full_lifecycle_and_unverified_supplier_blocked(client, db, world):
    s1 = world["users"]["supplier1"]
    s3 = world["users"]["supplier3"]
    reg_north = world["users"]["reg_north"]
    rdc_north = world["warehouses"]["rdc_north"]
    p_tomato = world["products"]["tomato"]

    r_unv = client.post(
        "/api/v1/suppliers/supply-requests",
        headers=auth_headers(s3),
        json={
            "product_id": str(p_tomato.id),
            "dest_warehouse_id": str(rdc_north.id),
            "qty_requested": "30.000",
        },
    )
    assert r_unv.status_code == 403
    assert r_unv.json()["error"]["code"] == "FORBIDDEN"

    r_create = client.post(
        "/api/v1/suppliers/supply-requests",
        headers=auth_headers(s1),
        json={
            "product_id": str(p_tomato.id),
            "dest_warehouse_id": str(rdc_north.id),
            "qty_requested": "40.000",
            "proposed_price_dzd": "95.00",
        },
    )
    assert r_create.status_code == 201
    sr_id = r_create.json()["id"]

    assert (
        client.post(
            f"/api/v1/rdc/supplies/{sr_id}/approve", headers=auth_headers(reg_north)
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/suppliers/supply-requests/{sr_id}/dispatch",
            headers=auth_headers(s1),
            json={"delivery_info": {"truck": "16-44521-125"}},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/rdc/supplies/{sr_id}/receive",
            headers=auth_headers(reg_north),
            json={"qty_received": "38.500", "quality_approved": True, "qa_note": "Fresh batch"},
        ).status_code
        == 200
    )

    rec = reconcile_inventory_ledger(db, rdc_north.id, p_tomato.id)
    assert rec["ok"] is True and rec["available_qty"] == Decimal("238.500")


def test_warehouse_transfer_rdc_to_local_and_cancel_workflow(client, db, world):
    loc_mgr = world["users"]["loc_mgr"]
    reg_north = world["users"]["reg_north"]
    rdc_north = world["warehouses"]["rdc_north"]
    loc_16 = world["warehouses"]["loc_16"]
    p_oil = world["products"]["oil"]

    r_tr = client.post(
        "/api/v1/transfers",
        headers=auth_headers(loc_mgr),
        json={
            "transfer_type": "RDC_TO_LOCAL",
            "source_warehouse_id": str(rdc_north.id),
            "dest_warehouse_id": str(loc_16.id),
            "items": [{"product_id": str(p_oil.id), "qty_requested": "15"}],
        },
    )
    assert r_tr.status_code == 201
    tr_id = r_tr.json()["id"]

    assert (
        client.patch(
            f"/api/v1/transfers/{tr_id}/approve", headers=auth_headers(reg_north)
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/transfers/{tr_id}/dispatch",
            headers=auth_headers(reg_north),
            json={"items": [{"product_id": str(p_oil.id), "qty_shipped": "15"}]},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/transfers/{tr_id}/receive",
            headers=auth_headers(loc_mgr),
            json={"items": [{"product_id": str(p_oil.id), "qty_received": "15"}]},
        ).status_code
        == 200
    )

    rec_src = reconcile_inventory_ledger(db, rdc_north.id, p_oil.id)
    rec_dst = reconcile_inventory_ledger(db, loc_16.id, p_oil.id)
    assert rec_src["ok"] and rec_src["available_qty"] == Decimal("85.000")
    assert rec_dst["ok"] and rec_dst["available_qty"] == Decimal("35.000")

    r_tr2 = client.post(
        "/api/v1/transfers",
        headers=auth_headers(loc_mgr),
        json={
            "transfer_type": "RDC_TO_LOCAL",
            "source_warehouse_id": str(rdc_north.id),
            "dest_warehouse_id": str(loc_16.id),
            "items": [{"product_id": str(p_oil.id), "qty_requested": "5"}],
        },
    )
    assert r_tr2.status_code == 201
    r_can = client.patch(
        f"/api/v1/transfers/{r_tr2.json()['id']}/cancel", headers=auth_headers(loc_mgr)
    )
    assert r_can.status_code == 200
    assert r_can.json()["status"] == "CANCELLED"
