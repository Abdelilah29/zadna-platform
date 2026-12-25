"""Full idempotent Algerian demo seed: 58 wilayas, 4 RDCs, 6 hubs, demo users, seasonal CSV, 20 products."""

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
from app.models.enums import MovementType, ReferenceType, Region, UnitType, UserRole, WarehouseType
from app.models.identity import Address, SupplierProfile, User, Warehouse, Wilaya
from app.models.platform import SystemSetting
from app.services.inventory_service import apply_inventory_movement, get_or_create_inventory
from app.services.seasonal_import_service import import_seasonal_csv

WILAYAS_58 = [
    (1, "Adrar", "أدرار", Region.SOUTH),
    (2, "Chlef", "الشلف", Region.WEST),
    (3, "Laghouat", "الأغواط", Region.SOUTH),
    (4, "Oum El Bouaghi", "أم البواقي", Region.EAST),
    (5, "Batna", "باتنة", Region.EAST),
    (6, "Béjaïa", "بجاية", Region.NORTH),
    (7, "Biskra", "بسكرة", Region.SOUTH),
    (8, "Béchar", "بشار", Region.SOUTH),
    (9, "Blida", "البليدة", Region.NORTH),
    (10, "Bouira", "البويرة", Region.NORTH),
    (11, "Tamanrasset", "تمنراست", Region.SOUTH),
    (12, "Tébessa", "تبسة", Region.EAST),
    (13, "Tlemcen", "تلمسان", Region.WEST),
    (14, "Tiaret", "تيارت", Region.WEST),
    (15, "Tizi Ouzou", "تيزي وزو", Region.NORTH),
    (16, "Alger", "الجزائر", Region.NORTH),
    (17, "Djelfa", "الجلفة", Region.SOUTH),
    (18, "Jijel", "جيجل", Region.EAST),
    (19, "Sétif", "سطيف", Region.EAST),
    (20, "Saïda", "سعيدة", Region.WEST),
    (21, "Skikda", "سكيكدة", Region.EAST),
    (22, "Sidi Bel Abbès", "سيدي بلعباس", Region.WEST),
    (23, "Annaba", "عنابة", Region.EAST),
    (24, "Guelma", "قالمة", Region.EAST),
    (25, "Constantine", "قسنطينة", Region.EAST),
    (26, "Médéa", "المدية", Region.NORTH),
    (27, "Mostaganem", "مستغانم", Region.WEST),
    (28, "M'Sila", "المسيلة", Region.EAST),
    (29, "Mascara", "معسكر", Region.WEST),
    (30, "Ouargla", "ورقلة", Region.SOUTH),
    (31, "Oran", "وهران", Region.WEST),
    (32, "El Bayadh", "البيض", Region.SOUTH),
    (33, "Illizi", "إليزي", Region.SOUTH),
    (34, "Bordj Bou Arréridj", "برج بوعريريج", Region.EAST),
    (35, "Boumerdès", "بومرداس", Region.NORTH),
    (36, "El Tarf", "الطارف", Region.EAST),
    (37, "Tindouf", "تندوف", Region.SOUTH),
    (38, "Tissemsilt", "تيسمسيلت", Region.WEST),
    (39, "El Oued", "الوادي", Region.SOUTH),
    (40, "Khenchela", "خنشلة", Region.EAST),
    (41, "Souk Ahras", "سوق أهراس", Region.EAST),
    (42, "Tipaza", "تيبازة", Region.NORTH),
    (43, "Mila", "ميلة", Region.EAST),
    (44, "Aïn Defla", "عين الدفلى", Region.NORTH),
    (45, "Naâma", "النعامة", Region.SOUTH),
    (46, "Aïn Témouchent", "عين تموشنت", Region.WEST),
    (47, "Ghardaïa", "غرداية", Region.SOUTH),
    (48, "Relizane", "غليزان", Region.WEST),
    (49, "Timimoun", "تيميمون", Region.SOUTH),
    (50, "Bordj Badji Mokhtar", "برج باجي مختار", Region.SOUTH),
    (51, "Ouled Djellal", "أولاد جلال", Region.SOUTH),
    (52, "Béni Abbès", "بني عباس", Region.SOUTH),
    (53, "In Salah", "عين صالح", Region.SOUTH),
    (54, "In Guezzam", "عين قزام", Region.SOUTH),
    (55, "Touggourt", "تقرت", Region.SOUTH),
    (56, "Djanet", "جانت", Region.SOUTH),
    (57, "El M'Ghair", "المغير", Region.SOUTH),
    (58, "El Meniaa", "المنيعة", Region.SOUTH),
]


def run() -> None:
    db = SessionLocal()
    try:
        for code, fr, ar, reg in WILAYAS_58:
            if db.get(Wilaya, code) is None:
                db.add(Wilaya(code=code, name_fr=fr, name_ar=ar, region=reg))
        db.flush()

        rdcs = {}
        for code, fr, ar, reg, wcode in [
            ("RDC-NORTH", "RDC Nord Blida", "المركز الجهوي الشمال", Region.NORTH, 9),
            ("RDC-EAST", "RDC Est Constantine", "المركز الجهوي الشرق", Region.EAST, 25),
            ("RDC-WEST", "RDC Ouest Oran", "المركز الجهوي الغرب", Region.WEST, 31),
            ("RDC-SOUTH", "RDC Sud Ouargla", "المركز الجهوي الجنوب", Region.SOUTH, 30),
        ]:
            wh = db.scalar(select(Warehouse).where(Warehouse.code == code))
            if wh is None:
                wh = Warehouse(
                    code=code,
                    name_fr=fr,
                    name_ar=ar,
                    type=WarehouseType.REGIONAL_DC,
                    region=reg,
                    wilaya_code=wcode,
                    is_active=True,
                )
                db.add(wh)
                db.flush()
            rdcs[reg] = wh

        locals_map = {}
        for code, fr, ar, reg, wcode in [
            ("LOC-16", "Hub Local Alger", "المستودع المحلي الجزائر", Region.NORTH, 16),
            ("LOC-09", "Hub Local Blida", "المستودع المحلي البليدة", Region.NORTH, 9),
            ("LOC-06", "Hub Local Béjaïa", "المستودع المحلي بجاية", Region.NORTH, 6),
            ("LOC-31", "Hub Local Oran", "المستودع المحلي وهران", Region.WEST, 31),
            ("LOC-25", "Hub Local Constantine", "المستودع المحلي قسنطينة", Region.EAST, 25),
            ("LOC-23", "Hub Local Annaba", "المستودع المحلي عنابة", Region.EAST, 23),
        ]:
            wh = db.scalar(select(Warehouse).where(Warehouse.code == code))
            if wh is None:
                wh = Warehouse(
                    code=code,
                    name_fr=fr,
                    name_ar=ar,
                    type=WarehouseType.LOCAL_WILAYA,
                    region=reg,
                    wilaya_code=wcode,
                    parent_rdc_id=rdcs[reg].id,
                    is_active=True,
                )
                db.add(wh)
                db.flush()
            locals_map[wcode] = wh

        pw = hash_password("DemoPass123!")

        def ensure_user(email, full_name, phone, role, wh=None, avail=None):
            u = db.scalar(select(User).where(User.email == email))
            if u is None:
                u = User(
                    full_name=full_name,
                    email=email,
                    phone=phone,
                    password_hash=pw,
                    role=role,
                    assigned_warehouse_id=wh.id if wh else None,
                    is_available=avail,
                    is_active=True,
                )
                db.add(u)
                db.flush()
            return u

        admin = ensure_user("admin@demo.dz", "Admin ZADNA", "0550000001", UserRole.ADMIN)
        ensure_user(
            "regional.north@demo.dz",
            "Karim RDC Nord",
            "0550000002",
            UserRole.REGIONAL_MGR,
            rdcs[Region.NORTH],
        )
        ensure_user(
            "local.alger@demo.dz",
            "Samira Local Alger",
            "0550000004",
            UserRole.LOCAL_MGR,
            locals_map[16],
        )
        ensure_user(
            "agent@demo.dz",
            "Youssef Livreur",
            "0550000005",
            UserRole.DELIVERY_AGENT,
            locals_map[16],
            True,
        )
        sup1 = ensure_user("supplier1@demo.dz", "Ferme Mitidja", "0550000006", UserRole.SUPPLIER)
        sup2 = ensure_user("supplier2@demo.dz", "Terroir Kabylie", "0550000007", UserRole.SUPPLIER)
        sup3 = ensure_user(
            "supplier3@demo.dz", "Verger En Attente", "0550000008", UserRole.SUPPLIER
        )
        cust = ensure_user("customer@demo.dz", "Amine Benali", "0550000009", UserRole.CUSTOMER)

        for u, fr, ar, wc, ver in [
            (sup1, "Ferme Mitidja", "مزرعة متيجة", 9, True),
            (sup2, "Terroir Kabylie", "خيرات القبائل", 6, True),
            (sup3, "Verger En Attente", "بستان قيد المراجعة", 16, False),
        ]:
            if db.get(SupplierProfile, u.id) is None:
                db.add(
                    SupplierProfile(
                        user_id=u.id,
                        farm_name_fr=fr,
                        farm_name_ar=ar,
                        wilaya_code=wc,
                        is_verified=ver,
                    )
                )

        if db.scalar(select(Address).where(Address.customer_id == cust.id)) is None:
            db.add(
                Address(
                    customer_id=cust.id,
                    label="Maison",
                    wilaya_code=16,
                    address="12 Rue Didouche Mourad, Alger Centre",
                    phone="0550000009",
                    is_default=True,
                )
            )

        for key, val in [
            ("antigaspi_hours", 48),
            ("antigaspi_discount_pct", 40),
            ("delivery_fee_dzd", 300),
        ]:
            if db.get(SystemSetting, key) is None:
                db.add(SystemSetting(key=key, value=val, updated_by=admin.id))

        csv_path = Path(__file__).resolve().parents[1] / "data" / "seasons_dirty.csv"
        if csv_path.exists():
            import_seasonal_csv(
                db, csv_path.read_text(encoding="utf-8"), source_name="seasons_dirty.csv"
            )

        cats = {}
        for slug, fr, ar, order in [
            ("legumes", "Légumes", "خضر", 1),
            ("fruits", "Fruits", "فواكه", 2),
            ("huiles-miel", "Huiles & Miel", "زيوت وعسل", 3),
            ("laitier-oeufs", "Laitier & Œufs", "ألبان وبيض", 4),
        ]:
            c = db.scalar(select(Category).where(Category.slug == slug))
            if c is None:
                c = Category(slug=slug, name_fr=fr, name_ar=ar, sort_order=order)
                db.add(c)
                db.flush()
            cats[slug] = c

        now = utcnow()
        catalog_rows = [
            (
                sup1,
                "legumes",
                "TOM-001",
                "Tomate Grappe",
                "طماطم",
                UnitType.WEIGHT_KG,
                "120.00",
                "0.250",
                "0.500",
                True,
                "10.000",
                "45.000",
                12,
            ),
            (
                sup1,
                "legumes",
                "PDT-002",
                "Pomme de terre",
                "بطاطا",
                UnitType.WEIGHT_KG,
                "95.00",
                "0.500",
                "1.000",
                True,
                "10.000",
                "60.000",
                10,
            ),
            (
                sup1,
                "legumes",
                "CRG-003",
                "Courgette Fraîche",
                "كوسة",
                UnitType.WEIGHT_KG,
                "110.00",
                "0.250",
                "0.500",
                True,
                "10.000",
                "25.000",
                60,
            ),
            (
                sup1,
                "legumes",
                "CAR-004",
                "Carotte Bio",
                "جزر",
                UnitType.WEIGHT_KG,
                "85.00",
                "0.500",
                "0.500",
                True,
                "10.000",
                "30.000",
                8,
            ),
            (
                sup1,
                "legumes",
                "OIG-005",
                "Oignon Rouge",
                "بصل أحمر",
                UnitType.WEIGHT_KG,
                "75.00",
                "0.500",
                "1.000",
                True,
                "10.000",
                "40.000",
                20,
            ),
            (
                sup1,
                "legumes",
                "ART-006",
                "Artichaut Mitidja",
                "قرنون",
                UnitType.WEIGHT_KG,
                "160.00",
                "0.500",
                "0.500",
                True,
                "10.000",
                "22.000",
                54,
            ),
            (
                sup1,
                "legumes",
                "CHF-007",
                "Chou-fleur",
                "قرنبيط",
                UnitType.UNIT,
                "140.00",
                "1.000",
                "1.000",
                True,
                "20.000",
                "28.000",
                52,
            ),
            (
                sup1,
                "fruits",
                "CLM-008",
                "Clémentine Mitidja",
                "مندرين",
                UnitType.WEIGHT_KG,
                "150.00",
                "0.500",
                "1.000",
                True,
                "10.000",
                "55.000",
                14,
            ),
            (
                sup1,
                "fruits",
                "ORG-009",
                "Orange Thomson",
                "برتقال تومسون",
                UnitType.WEIGHT_KG,
                "135.00",
                "0.500",
                "1.000",
                True,
                "10.000",
                "48.000",
                18,
            ),
            (
                sup1,
                "fruits",
                "GRN-010",
                "Grenade Douce",
                "رمان",
                UnitType.WEIGHT_KG,
                "220.00",
                "0.500",
                "0.500",
                True,
                "10.000",
                "6.000",
                12,
            ),
            (
                sup1,
                "fruits",
                "DAT-011",
                "Datte Deglet Nour",
                "تمر دقلة نور",
                UnitType.WEIGHT_KG,
                "680.00",
                "0.500",
                "0.500",
                False,
                "10.000",
                "35.000",
                None,
            ),
            (
                sup2,
                "huiles-miel",
                "OIL-012",
                "Huile d'Olive Vierge 1L",
                "زيت زيتون بكر",
                UnitType.UNIT,
                "1100.00",
                "1.000",
                "1.000",
                False,
                "20.000",
                "30.000",
                None,
            ),
            (
                sup2,
                "huiles-miel",
                "MIE-013",
                "Miel de Montagne 500g",
                "عسل جبلي",
                UnitType.UNIT,
                "1800.00",
                "1.000",
                "1.000",
                False,
                "20.000",
                "18.000",
                None,
            ),
            (
                sup2,
                "huiles-miel",
                "FIG-014",
                "Figues Sèches Kabylie 500g",
                "تين مجفف",
                UnitType.UNIT,
                "650.00",
                "1.000",
                "1.000",
                False,
                "20.000",
                "24.000",
                None,
            ),
            (
                sup2,
                "laitier-oeufs",
                "OEU-015",
                "Œufs Fermiers (x12)",
                "بيض مزرعة",
                UnitType.UNIT,
                "320.00",
                "1.000",
                "1.000",
                True,
                "20.000",
                "25.000",
                50,
            ),
            (
                sup2,
                "laitier-oeufs",
                "LBN-016",
                "Lben Fermier 1L",
                "لبن طبيعي",
                UnitType.UNIT,
                "130.00",
                "1.000",
                "1.000",
                True,
                "20.000",
                "15.000",
                6,
            ),
            (
                sup2,
                "laitier-oeufs",
                "JBN-017",
                "Fromage Jben Traditionnel",
                "جبن تقليدي",
                UnitType.UNIT,
                "280.00",
                "1.000",
                "1.000",
                True,
                "20.000",
                "12.000",
                10,
            ),
            (
                sup1,
                "legumes",
                "POI-018",
                "Poivron Vert",
                "فلفل أخضر",
                UnitType.WEIGHT_KG,
                "145.00",
                "0.250",
                "0.500",
                True,
                "10.000",
                "18.000",
                15,
            ),
            (
                sup1,
                "legumes",
                "AUB-019",
                "Aubergine",
                "باذنجان",
                UnitType.WEIGHT_KG,
                "130.00",
                "0.250",
                "0.500",
                True,
                "10.000",
                "16.000",
                16,
            ),
            (
                sup2,
                "huiles-miel",
                "OLI-020",
                "Olives Vertes Marinées 500g",
                "زيتون أخضر",
                UnitType.UNIT,
                "350.00",
                "1.000",
                "1.000",
                False,
                "20.000",
                "22.000",
                None,
            ),
        ]

        for (
            sup,
            cslug,
            sku,
            fr,
            ar,
            utype,
            price,
            step,
            minq,
            fresh,
            thresh,
            qty,
            age_h,
        ) in catalog_rows:
            p = db.scalar(select(Product).where(Product.sku == sku))
            if p is None:
                p = Product(
                    supplier_id=sup.id,
                    category_id=cats[cslug].id,
                    sku=sku,
                    name_fr=fr,
                    name_ar=ar,
                    unit_type=utype,
                    base_price_dzd=Decimal(price),
                    qty_step=Decimal(step),
                    min_order_qty=Decimal(minq),
                    is_fresh=fresh,
                    antigaspi_stock_threshold=Decimal(thresh),
                    is_active=True,
                )
                db.add(p)
                db.flush()
                harv = now - timedelta(hours=age_h) if age_h is not None else None
                for wh, mult in [
                    (locals_map[16], Decimal("1")),
                    (rdcs[Region.NORTH], Decimal("3")),
                ]:
                    inv = get_or_create_inventory(db, wh.id, p.id, lock=True)
                    apply_inventory_movement(
                        db=db,
                        inv=inv,
                        movement_type=MovementType.SUPPLY_IN,
                        qty_delta=Decimal(qty) * mult,
                        reserved_delta=Decimal("0.000"),
                        reference_type=ReferenceType.MANUAL,
                        reference_id=None,
                        actor_id=admin.id,
                        note="seed.py initial stock",
                        incoming_harvested_at=harv,
                        product_name_fr=p.name_fr,
                    )

        db.commit()
        print("seed.py completed successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    run()
