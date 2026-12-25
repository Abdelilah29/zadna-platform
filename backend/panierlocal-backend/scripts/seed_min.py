"""Minimal idempotent seed for fast local smoke tests (Alger 16 + Blida 9)."""

import sys
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select

from app.core.db import SessionLocal
from app.core.security import hash_password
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
from app.services.inventory_service import apply_inventory_movement, get_or_create_inventory


def run() -> None:
    db = SessionLocal()
    try:
        for code, fr, ar, reg in [
            (9, "Blida", "البليدة", Region.NORTH),
            (16, "Alger", "الجزائر", Region.NORTH),
        ]:
            if db.get(Wilaya, code) is None:
                db.add(Wilaya(code=code, name_fr=fr, name_ar=ar, region=reg))
        db.flush()

        rdc = db.scalar(select(Warehouse).where(Warehouse.code == "RDC-NORTH"))
        if rdc is None:
            rdc = Warehouse(
                code="RDC-NORTH",
                name_fr="RDC Nord Blida",
                name_ar="المركز الجهوي الشمال",
                type=WarehouseType.REGIONAL_DC,
                region=Region.NORTH,
                wilaya_code=9,
                is_active=True,
            )
            db.add(rdc)
            db.flush()

        loc = db.scalar(select(Warehouse).where(Warehouse.code == "LOC-16"))
        if loc is None:
            loc = Warehouse(
                code="LOC-16",
                name_fr="Hub Local Alger",
                name_ar="المستودع المحلي الجزائر",
                type=WarehouseType.LOCAL_WILAYA,
                region=Region.NORTH,
                wilaya_code=16,
                parent_rdc_id=rdc.id,
                is_active=True,
            )
            db.add(loc)
            db.flush()

        pw = hash_password("DemoPass123!")

        def _ensure(email, full_name, phone, role, wh_id=None, avail=None):
            u = db.scalar(select(User).where(User.email == email))
            if u is None:
                u = User(
                    full_name=full_name,
                    email=email,
                    phone=phone,
                    password_hash=pw,
                    role=role,
                    assigned_warehouse_id=wh_id,
                    is_available=avail,
                    is_active=True,
                )
                db.add(u)
                db.flush()
            return u

        admin = _ensure("admin@demo.dz", "Admin ZADNA", "0550000001", UserRole.ADMIN)
        sup1 = _ensure("supplier1@demo.dz", "Ferme Mitidja", "0550000006", UserRole.SUPPLIER)
        _ensure("customer@demo.dz", "Amine Benali", "0550000009", UserRole.CUSTOMER)
        _ensure(
            "local.alger@demo.dz", "Samira Local Alger", "0550000004", UserRole.LOCAL_MGR, loc.id
        )
        _ensure(
            "agent@demo.dz", "Youssef Livreur", "0550000005", UserRole.DELIVERY_AGENT, loc.id, True
        )

        if db.get(SupplierProfile, sup1.id) is None:
            db.add(
                SupplierProfile(
                    user_id=sup1.id,
                    farm_name_fr="Ferme Mitidja",
                    farm_name_ar="مزرعة متيجة",
                    wilaya_code=9,
                    is_verified=True,
                )
            )

        cat = db.scalar(select(Category).where(Category.slug == "legumes"))
        if cat is None:
            cat = Category(slug="legumes", name_fr="Légumes", name_ar="خضر", sort_order=1)
            db.add(cat)
            db.flush()

        prod = db.scalar(select(Product).where(Product.sku == "TOM-001"))
        if prod is None:
            prod = Product(
                supplier_id=sup1.id,
                category_id=cat.id,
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
            db.add(prod)
            db.flush()
            inv = get_or_create_inventory(db, loc.id, prod.id, lock=True)
            apply_inventory_movement(
                db=db,
                inv=inv,
                movement_type=MovementType.SUPPLY_IN,
                qty_delta=Decimal("40.000"),
                reserved_delta=Decimal("0.000"),
                reference_type=ReferenceType.MANUAL,
                reference_id=None,
                actor_id=admin.id,
                note="seed_min initial stock",
                incoming_harvested_at=utcnow() - timedelta(hours=12),
                product_name_fr=prod.name_fr,
            )

        db.commit()
        print("seed_min.py completed successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    run()
