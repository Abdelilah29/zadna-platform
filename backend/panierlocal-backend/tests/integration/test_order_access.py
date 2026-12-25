import pytest

from app.models.enums import Region, UserRole, WarehouseType
from app.models.identity import User, Warehouse
from tests.conftest import auth_headers

pytestmark = pytest.mark.integration


def _create_order(client, world) -> str:
    headers = auth_headers(world["users"]["customer1"])
    client.put(
        "/api/v1/cart/items",
        headers=headers,
        json={
            "product_id": str(world["products"]["tomato"].id),
            "quantity": "1.000",
            "wilaya_code": 16,
        },
    )
    res = client.post(
        "/api/v1/orders",
        headers={**headers, "Idempotency-Key": "access-check-001"},
        json={"delivery_address": "Alger Centre", "delivery_phone": "0550000009"},
    )
    assert res.status_code == 201
    return res.json()["order"]["id"]


def test_regional_manager_only_reads_orders_of_own_rdc(client, db, world):
    url = f"/api/v1/orders/{_create_order(client, world)}"

    own = client.get(url, headers=auth_headers(world["users"]["reg_north"]))
    assert own.status_code == 200
    assert own.json()["delivery_code"] is None

    other = client.get(url, headers=auth_headers(world["users"]["reg_east"]))
    assert other.status_code == 404
    assert other.json()["error"]["code"] == "NOT_FOUND"

    unassigned = db.merge(world["users"]["reg_north"])
    unassigned.assigned_warehouse_id = None
    db.commit()
    assert client.get(url, headers=auth_headers(unassigned)).status_code == 404


def _add_east_local_manager(db, world) -> User:
    rdc_east = world["warehouses"]["rdc_east"]
    local = Warehouse(
        code="LOC-25",
        name_fr="Hub Local Constantine",
        name_ar="Constantine",
        type=WarehouseType.LOCAL_WILAYA,
        region=Region.EAST,
        wilaya_code=25,
        parent_rdc_id=rdc_east.id,
        is_active=True,
    )
    db.add(local)
    db.flush()
    manager = User(
        full_name="Local Constantine",
        email="local.constantine@demo.dz",
        phone="0550000011",
        password_hash=world["users"]["loc_mgr"].password_hash,
        role=UserRole.LOCAL_MGR,
        assigned_warehouse_id=local.id,
        is_active=True,
    )
    db.add(manager)
    db.commit()
    return manager


def test_admin_and_local_manager_order_access(client, db, world):
    url = f"/api/v1/orders/{_create_order(client, world)}"
    other_local = _add_east_local_manager(db, world)

    assert client.get(url, headers=auth_headers(world["users"]["admin"])).status_code == 200
    assert client.get(url, headers=auth_headers(world["users"]["loc_mgr"])).status_code == 200
    assert client.get(url, headers=auth_headers(other_local)).status_code == 404


@pytest.mark.parametrize("manager", ["reg_north", "reg_east"])
def test_regional_manager_has_no_other_order_endpoint(client, world, manager):
    order_id = _create_order(client, world)
    admin = auth_headers(world["users"]["admin"])
    before = client.get(f"/api/v1/orders/{order_id}", headers=admin).json()
    sub_id = before["sub_orders"][0]["id"]
    headers = auth_headers(world["users"][manager])

    # Every route that takes an order or sub-order id, discovered from the app itself
    checked = 0
    for path, operations in client.app.openapi()["paths"].items():
        if "{order_id}" not in path and "{sub_order_id}" not in path:
            continue
        url = path.replace("{order_id}", order_id).replace("{sub_order_id}", sub_id)
        for method in operations:
            if method == "get" and path == "/api/v1/orders/{order_id}":
                continue  # covered above
            body = {
                "to_status": "CANCELLED",
                "reason": "probe",
                "delivery_code": "000000",
                "delivery_agent_id": str(world["users"]["agent"].id),
                "stars": 5,
            }
            res = client.request(method.upper(), url, headers=headers, json=body)
            assert res.status_code in {403, 404}, (method, path, res.status_code, res.text)
            checked += 1
    assert checked >= 7

    for url in ("/api/v1/warehouse/orders", "/api/v1/orders/my", "/api/v1/suppliers/sub-orders"):
        assert client.get(url, headers=headers).status_code == 403, url
    assert client.get(f"/api/v1/orders/{order_id}", headers=admin).json() == before
