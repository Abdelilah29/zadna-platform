from pathlib import Path

import pytest

from tests.conftest import auth_headers

pytestmark = pytest.mark.integration


def test_catalog_antigaspi_filter_and_seasonal_csv_import_idempotency(client, world):
    r_ag = client.get("/api/v1/catalog", params={"wilaya": 16, "antigaspi": "true"})
    assert r_ag.status_code == 200
    items = r_ag.json()["items"]
    assert len(items) == 1
    assert items[0]["sku"] == "COURG-AG"
    assert items[0]["antigaspi_active"] is True
    assert items[0]["effective_price_dzd"] == "60.00"

    csv_bytes = Path("data/seasons_dirty.csv").read_bytes()
    admin_h = auth_headers(world["users"]["admin"])

    r_imp1 = client.post(
        "/api/v1/admin/seasonal-produce/import",
        headers=admin_h,
        files={"file": ("seasons_dirty.csv", csv_bytes, "text/csv")},
    )
    assert r_imp1.status_code == 200
    rep1 = r_imp1.json()
    assert rep1["inserted"] > 0 and rep1["rejected"] > 0
    assert len(rep1["rejected_rows"]) == rep1["rejected"]

    r_imp2 = client.post(
        "/api/v1/admin/seasonal-produce/import",
        headers=admin_h,
        files={"file": ("seasons_dirty.csv", csv_bytes, "text/csv")},
    )
    assert r_imp2.status_code == 200
    rep2 = r_imp2.json()
    assert rep2["inserted"] == 0 and rep2["updated"] == 0
