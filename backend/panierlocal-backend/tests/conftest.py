"""Pytest fixtures for real PostgreSQL 16 / Neon integration tests.

Safety:
- Integration tests MUST run against a dedicated TEST_DATABASE_URL (never prod/dev).
- Refuses to truncate tables if TEST_DATABASE_URL equals DATABASE_URL unless the
  database name explicitly contains 'test' (or ALLOW_UNSAFE_TEST_DB=1 is set).
- Runs Alembic migrations up to `head` (including the append-only ledger trigger).
"""

import os
from collections.abc import Generator
from datetime import timedelta
from decimal import Decimal
from urllib.parse import urlparse

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from alembic import command
from app.core.config import get_settings, normalize_database_url
from app.core.db import get_db
from app.core.rate_limit import login_rate_limiter
from app.core.security import create_access_token, hash_password
from app.main import create_app
from app.models.base import utcnow
from app.models.catalog import Category, Product
from app.models.enums import (
    MovementType,
    ReferenceType,
    Region,
    UnitType,
    UserRole,
    WarehouseType,
)
from app.models.identity import SupplierProfile, User, Warehouse, Wilaya
from app.services.inventory_service import (
    apply_inventory_movement,
    get_or_create_inventory,
)


def _resolve_test_database_url() -> str:
    test_url = os.getenv("TEST_DATABASE_URL") or get_settings().TEST_DATABASE_URL
    if not test_url:
        pytest.skip(
            "TEST_DATABASE_URL is not set. Point TEST_DATABASE_URL to a dedicated "
            "PostgreSQL 16 / Neon test database to execute integration tests."
        )
    if not test_url.startswith("postgresql"):
        raise RuntimeError(
            f"Integration tests require PostgreSQL (got {test_url.split('://')[0]!r})."
        )
    test_url = normalize_database_url(test_url)
    prod_url = normalize_database_url(os.getenv("DATABASE_URL") or get_settings().DATABASE_URL)
    db_name = urlparse(test_url.replace("postgresql+psycopg://", "postgresql://")).path.lstrip("/")
    if (
        test_url == prod_url
        and "test" not in db_name.lower()
        and os.getenv("ALLOW_UNSAFE_TEST_DB") != "1"
    ):
        raise RuntimeError(
            "Refusing to run destructive integration tests against DATABASE_URL. "
            "Configure a separate TEST_DATABASE_URL whose database name contains 'test'."
        )
    return test_url


@pytest.fixture(scope="session")
def test_engine():
    test_url = _resolve_test_database_url()
    os.environ["DATABASE_URL"] = test_url
    get_settings.cache_clear()

    alembic_cfg = Config("alembic.ini")
    alembic_cfg.set_main_option("sqlalchemy.url", test_url)
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(test_url, pool_pre_ping=True, future=True)
    yield engine
    engine.dispose()


@pytest.fixture(scope="session")
def TestSessionLocal(test_engine):
    return sessionmaker(
        bind=test_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )


def _truncate_all_tables(engine) -> None:
    tables = [
        "order_ratings",
        "sub_order_status_history",
        "order_items",
        "sub_orders",
        "orders",
        "cart_items",
        "carts",
        "inventory_movements",
        "alerts",
        "stock_transfer_items",
        "stock_transfers",
        "supply_requests",
        "warehouse_inventories",
        "products",
        "seasonal_produce",
        "categories",
        "notifications",
        "addresses",
        "supplier_profiles",
        "users",
        "warehouses",
        "wilayas",
        "system_settings",
    ]
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE TABLE {', '.join(tables)} RESTART IDENTITY CASCADE"))


@pytest.fixture(autouse=True)
def reset_state(request):
    if "integration" not in request.keywords:
        yield
        return
    test_engine = request.getfixturevalue("test_engine")
    login_rate_limiter.reset()
    _truncate_all_tables(test_engine)
    yield
    login_rate_limiter.reset()


@pytest.fixture()
def db(TestSessionLocal) -> Generator[Session, None, None]:
    session = TestSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(TestSessionLocal) -> Generator[TestClient, None, None]:
    app = create_app()

    def _override_get_db() -> Generator[Session, None, None]:
        session = TestSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()


def auth_headers(user: User) -> dict[str, str]:
    token, _ = create_access_token(user.id, user.role.value)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def world(db: Session) -> dict:
    w16 = Wilaya(code=16, name_fr="Alger", name_ar="الجزائر", region=Region.NORTH)
    w9 = Wilaya(code=9, name_fr="Blida", name_ar="البليدة", region=Region.NORTH)
    w25 = Wilaya(code=25, name_fr="Constantine", name_ar="قسنطينة", region=Region.EAST)
    w11 = Wilaya(code=11, name_fr="Tamanrasset", name_ar="تمنراست", region=Region.SOUTH)
    db.add_all([w16, w9, w25, w11])
    db.flush()

    rdc_north = Warehouse(
        code="RDC-NORTH",
        name_fr="RDC Nord Blida",
        name_ar="المركز الجهوي الشمال",
        type=WarehouseType.REGIONAL_DC,
        region=Region.NORTH,
        wilaya_code=9,
        address="Zone Industrielle Ben Boulaid, Blida",
        is_active=True,
    )
    rdc_east = Warehouse(
        code="RDC-EAST",
        name_fr="RDC Est Constantine",
        name_ar="المركز الجهوي الشرق",
        type=WarehouseType.REGIONAL_DC,
        region=Region.EAST,
        wilaya_code=25,
        address="Zone Palma, Constantine",
        is_active=True,
    )
    db.add_all([rdc_north, rdc_east])
    db.flush()

    loc_16 = Warehouse(
        code="LOC-16",
        name_fr="Hub Local Alger Centre",
        name_ar="المستودع المحلي الجزائر",
        type=WarehouseType.LOCAL_WILAYA,
        region=Region.NORTH,
        wilaya_code=16,
        parent_rdc_id=rdc_north.id,
        address="Bab Ezzouar, Alger",
        is_active=True,
    )
    db.add(loc_16)
    db.flush()

    pw = hash_password("DemoPass123!")

    admin = User(
        full_name="Admin ZADNA",
        email="admin@demo.dz",
        phone="0550000001",
        password_hash=pw,
        role=UserRole.ADMIN,
        is_active=True,
    )
    reg_north = User(
        full_name="Karim Regional Nord",
        email="regional.north@demo.dz",
        phone="0550000002",
        password_hash=pw,
        role=UserRole.REGIONAL_MGR,
        assigned_warehouse_id=rdc_north.id,
        is_active=True,
    )
    reg_east = User(
        full_name="Nabil Regional Est",
        email="regional.east@demo.dz",
        phone="0550000003",
        password_hash=pw,
        role=UserRole.REGIONAL_MGR,
        assigned_warehouse_id=rdc_east.id,
        is_active=True,
    )
    loc_mgr = User(
        full_name="Samira Local Alger",
        email="local.alger@demo.dz",
        phone="0550000004",
        password_hash=pw,
        role=UserRole.LOCAL_MGR,
        assigned_warehouse_id=loc_16.id,
        is_active=True,
    )
    agent = User(
        full_name="Youssef Livreur",
        email="agent@demo.dz",
        phone="0550000005",
        password_hash=pw,
        role=UserRole.DELIVERY_AGENT,
        assigned_warehouse_id=loc_16.id,
        is_available=True,
        is_active=True,
    )
    supplier1 = User(
        full_name="Ferme Mitidja",
        email="supplier1@demo.dz",
        phone="0550000006",
        password_hash=pw,
        role=UserRole.SUPPLIER,
        is_active=True,
    )
    supplier2 = User(
        full_name="Huilerie Kabylie",
        email="supplier2@demo.dz",
        phone="0550000007",
        password_hash=pw,
        role=UserRole.SUPPLIER,
        is_active=True,
    )
    supplier3 = User(
        full_name="Verger En Attente",
        email="supplier3@demo.dz",
        phone="0550000008",
        password_hash=pw,
        role=UserRole.SUPPLIER,
        is_active=True,
    )
    customer1 = User(
        full_name="Amine Benali",
        email="customer@demo.dz",
        phone="0550000009",
        password_hash=pw,
        role=UserRole.CUSTOMER,
        is_active=True,
    )
    customer2 = User(
        full_name="Lina Kaci",
        email="customer2@demo.dz",
        phone="0550000010",
        password_hash=pw,
        role=UserRole.CUSTOMER,
        is_active=True,
    )
    db.add_all(
        [
            admin,
            reg_north,
            reg_east,
            loc_mgr,
            agent,
            supplier1,
            supplier2,
            supplier3,
            customer1,
            customer2,
        ]
    )
    db.flush()

    db.add_all(
        [
            SupplierProfile(
                user_id=supplier1.id,
                farm_name_fr="Ferme Mitidja",
                farm_name_ar="مزرعة متيجة",
                wilaya_code=9,
                is_verified=True,
            ),
            SupplierProfile(
                user_id=supplier2.id,
                farm_name_fr="Huilerie Kabylie",
                farm_name_ar="معصرة القبائل",
                wilaya_code=9,
                is_verified=True,
            ),
            SupplierProfile(
                user_id=supplier3.id,
                farm_name_fr="Verger En Attente",
                farm_name_ar="بستان قيد المراجعة",
                wilaya_code=16,
                is_verified=False,
            ),
        ]
    )

    cat_veg = Category(slug="legumes", name_fr="Légumes", name_ar="خضر", sort_order=1)
    cat_oil = Category(slug="huiles", name_fr="Huiles & Terroir", name_ar="زيوت", sort_order=2)
    db.add_all([cat_veg, cat_oil])
    db.flush()

    p_tomato = Product(
        supplier_id=supplier1.id,
        category_id=cat_veg.id,
        sku="TOM-001",
        name_fr="Tomate Grappe",
        name_ar="طماطم",
        unit_type=UnitType.WEIGHT_KG,
        base_price_dzd=Decimal("120.00"),
        qty_step=Decimal("0.250"),
        min_order_qty=Decimal("0.500"),
        is_fresh=True,
        antigaspi_stock_threshold=Decimal("10.000"),
        is_active=True,
    )
    p_oil = Product(
        supplier_id=supplier2.id,
        category_id=cat_oil.id,
        sku="OIL-001",
        name_fr="Huile d'Olive 1L",
        name_ar="زيت زيتون",
        unit_type=UnitType.UNIT,
        base_price_dzd=Decimal("950.00"),
        qty_step=Decimal("1.000"),
        min_order_qty=Decimal("1.000"),
        is_fresh=False,
        antigaspi_stock_threshold=Decimal("10.000"),
        is_active=True,
    )
    p_ag = Product(
        supplier_id=supplier1.id,
        category_id=cat_veg.id,
        sku="COURG-AG",
        name_fr="Courgette Anti-Gaspi",
        name_ar="كوسة",
        unit_type=UnitType.WEIGHT_KG,
        base_price_dzd=Decimal("100.00"),
        qty_step=Decimal("0.500"),
        min_order_qty=Decimal("0.500"),
        is_fresh=True,
        antigaspi_stock_threshold=Decimal("5.000"),
        is_active=True,
    )
    db.add_all([p_tomato, p_oil, p_ag])
    db.flush()

    now = utcnow()
    for wh, prod, qty, harv in [
        (loc_16, p_tomato, Decimal("50.000"), now - timedelta(hours=10)),
        (loc_16, p_oil, Decimal("20.000"), None),
        (loc_16, p_ag, Decimal("15.000"), now - timedelta(hours=60)),
        (rdc_north, p_tomato, Decimal("200.000"), now - timedelta(hours=6)),
        (rdc_north, p_oil, Decimal("100.000"), None),
    ]:
        inv = get_or_create_inventory(db, wh.id, prod.id, lock=True)
        apply_inventory_movement(
            db=db,
            inv=inv,
            movement_type=MovementType.SUPPLY_IN,
            qty_delta=qty,
            reserved_delta=Decimal("0.000"),
            reference_type=ReferenceType.MANUAL,
            reference_id=None,
            actor_id=admin.id,
            note="Test world initial stock",
            incoming_harvested_at=harv,
            product_name_fr=prod.name_fr,
        )

    db.commit()
    return {
        "wilayas": {"16": w16, "9": w9, "25": w25, "11": w11},
        "warehouses": {"rdc_north": rdc_north, "rdc_east": rdc_east, "loc_16": loc_16},
        "users": {
            "admin": admin,
            "reg_north": reg_north,
            "reg_east": reg_east,
            "loc_mgr": loc_mgr,
            "agent": agent,
            "supplier1": supplier1,
            "supplier2": supplier2,
            "supplier3": supplier3,
            "customer1": customer1,
            "customer2": customer2,
        },
        "categories": {"veg": cat_veg, "oil": cat_oil},
        "products": {"tomato": p_tomato, "oil": p_oil, "ag": p_ag},
    }
