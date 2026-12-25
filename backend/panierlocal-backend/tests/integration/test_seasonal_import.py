from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.models.catalog import Product, SeasonalProduce
from app.models.enums import ProduceType
from app.services.seasonal_import_service import import_seasonal_csv
from tests.conftest import auth_headers

pytestmark = pytest.mark.integration

IMPORT_URL = "/api/v1/admin/seasonal-produce/import"
DEMO_CSV = Path("data/seasons_dirty.csv")


def _count(db) -> int:
    return db.scalar(select(func.count()).select_from(SeasonalProduce))


def _post(client, headers, content: bytes, name: str = "upload.csv"):
    return client.post(IMPORT_URL, headers=headers, files={"file": (name, content, "text/csv")})


def test_new_four_column_format_inserts_rows_and_is_idempotent(client, world, db):
    admin_h = auth_headers(world["users"]["admin"])
    content = DEMO_CSV.read_bytes()

    first = _post(client, admin_h, content, "seasons_dirty.csv")
    assert first.status_code == 200
    rep1 = first.json()
    assert rep1["rows_read"] == 19
    assert rep1["inserted"] == 15  # 16 valid rows, "Tomate" appears twice
    assert rep1["updated"] == 0
    assert rep1["unchanged"] == 1
    assert rep1["rejected"] == 3
    assert {r["reason"] for r in rep1["rejected_rows"]} == {
        "empty name",
        "invalid month: 13",
        "invalid produce_type: UNKNOWN",
    }
    assert rep1["linked_products"] == 2  # "Tomate Grappe" and "Courgette Anti-Gaspi"
    assert _count(db) == 15

    tomate = db.scalar(select(SeasonalProduce).where(SeasonalProduce.name_normalized == "tomate"))
    assert tomate.name_display == "Tomate"
    assert tomate.produce_type == ProduceType.VEGETABLE
    assert tomate.months_mask == sum(1 << (m - 1) for m in (5, 6, 7, 8, 9, 10))
    assert tomate.source == "seasons_dirty.csv"

    second = _post(client, admin_h, content, "seasons_dirty.csv")
    assert second.status_code == 200
    rep2 = second.json()
    assert (rep2["inserted"], rep2["updated"], rep2["linked_products"]) == (0, 0, 0)
    assert rep2["unchanged"] == 16
    assert rep2["rejected"] == 3
    assert _count(db) == 15


def test_products_are_linked_to_seasonal_produce(client, world, db):
    _post(client, auth_headers(world["users"]["admin"]), DEMO_CSV.read_bytes())
    tomato = db.scalar(select(Product).where(Product.sku == "TOM-001"))
    courgette = db.scalar(select(Product).where(Product.sku == "COURG-AG"))
    oil = db.scalar(select(Product).where(Product.sku == "OIL-001"))
    assert tomato.seasonal_produce_id is not None
    assert courgette.seasonal_produce_id is not None
    assert oil.seasonal_produce_id is None


def test_legacy_format_still_works_and_is_idempotent(db):
    legacy = (
        "name,type,months,source\n"
        "Melon,fruit,juin-sept,ministere.csv\n"
        "Carotte,legume,1-5,\n"
        "Sans Mois,fruit,xyz\n"
        ",fruit,3\n"
        "Trop Court,fruit\n"
    )
    rep1 = import_seasonal_csv(db, legacy, source_name="legacy_upload.csv")
    assert (rep1.rows_read, rep1.inserted, rep1.rejected) == (5, 2, 3)
    assert {r.reason for r in rep1.rejected_rows} == {
        "invalid month: xyz",
        "empty name",
        "expected at least 3 columns (name,type,months)",
    }
    melon = db.scalar(select(SeasonalProduce).where(SeasonalProduce.name_normalized == "melon"))
    carotte = db.scalar(select(SeasonalProduce).where(SeasonalProduce.name_normalized == "carotte"))
    assert melon.source == "ministere.csv"  # explicit source column wins
    assert carotte.source == "legacy_upload.csv"  # empty source falls back to the file name
    assert melon.produce_type == ProduceType.FRUIT
    assert carotte.produce_type == ProduceType.VEGETABLE

    rep2 = import_seasonal_csv(db, legacy, source_name="legacy_upload.csv")
    assert (rep2.inserted, rep2.updated, rep2.unchanged, rep2.rejected) == (0, 0, 2, 3)
    assert _count(db) == 2


def test_same_produce_imported_in_both_formats_is_not_duplicated(db):
    old = "name,type,months\nTomate,vegetable,5;6;7\n"
    new = "name_fr,name_ar,produce_type,months\nTomate,طماطم,VEGETABLE,5;6;7\n"
    assert import_seasonal_csv(db, old).inserted == 1
    rep = import_seasonal_csv(db, new)
    assert (rep.inserted, rep.updated, rep.unchanged) == (0, 0, 1)

    changed = "name_fr,name_ar,produce_type,months\nTomate,طماطم,VEGETABLE,4;5;6;7\n"
    rep = import_seasonal_csv(db, changed)
    assert (rep.inserted, rep.updated, rep.unchanged) == (0, 1, 0)
    assert _count(db) == 1


def test_csv_without_required_columns_returns_422(client, world, db):
    res = _post(client, auth_headers(world["users"]["admin"]), b"name_fr,name_ar\nTomate,x\n")
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "VALIDATION_ERROR"
    assert _count(db) == 0


def test_import_requires_admin(client, world):
    res = _post(client, auth_headers(world["users"]["customer1"]), DEMO_CSV.read_bytes())
    assert res.status_code == 403
