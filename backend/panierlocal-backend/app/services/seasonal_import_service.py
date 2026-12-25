from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.domain.seasonal_csv import SeasonCsvFormatError, parse_seasonal_csv
from app.domain.seasonality import normalize_produce_name
from app.models.base import utcnow
from app.models.catalog import Product, SeasonalProduce
from app.models.enums import ProduceType
from app.schemas.catalog import SeasonalImportRejectedRow, SeasonalImportReport


def import_seasonal_csv(
    db: Session,
    csv_text: str,
    source_name: str = "upload.csv",
) -> SeasonalImportReport:
    """Idempotent upsert of seasonal produce from a CSV.

    Accepts ``name_fr,name_ar,produce_type,months`` (name_ar is ignored) and the legacy
    ``name,type,months[,source]`` layout. Rows are matched on the normalized name.
    """
    try:
        parsed = parse_seasonal_csv(csv_text)
    except SeasonCsvFormatError as exc:
        raise AppError(422, "VALIDATION_ERROR", str(exc)) from exc

    inserted = 0
    updated = 0
    unchanged = 0
    rejected_rows = [
        SeasonalImportRejectedRow(line=r.line, raw=r.raw, reason=r.reason) for r in parsed.rejected
    ]

    now = utcnow()
    existing_by_norm = {sp.name_normalized: sp for sp in db.scalars(select(SeasonalProduce)).all()}

    for row in parsed.rows:
        ptype = ProduceType(row.produce_type)
        row_source = row.source or source_name
        norm = row.normalized
        display = row.display

        existing = existing_by_norm.get(norm)
        if existing is None:
            sp = SeasonalProduce(
                name_display=display,
                name_normalized=norm,
                produce_type=ptype,
                months_mask=row.months_mask,
                source=row_source,
                imported_at=now,
                updated_at=now,
            )
            db.add(sp)
            existing_by_norm[norm] = sp
            inserted += 1
        else:
            if (
                existing.name_display == display
                and existing.produce_type == ptype
                and existing.months_mask == row.months_mask
            ):
                unchanged += 1
            else:
                existing.name_display = display
                existing.produce_type = ptype
                existing.months_mask = row.months_mask
                existing.source = row_source
                existing.updated_at = now
                updated += 1

    db.flush()

    # Re-link products whose normalized name matches or contains a seasonal produce
    linked_products = 0
    products = db.scalars(select(Product)).all()
    for p in products:
        p_norm = normalize_produce_name(p.name_fr)
        matched = existing_by_norm.get(p_norm)
        if matched is None:
            for norm_key, sp_obj in existing_by_norm.items():
                if norm_key and norm_key in p_norm:
                    matched = sp_obj
                    break
        if matched is not None and p.seasonal_produce_id != matched.id:
            p.seasonal_produce_id = matched.id
            linked_products += 1

    db.commit()
    return SeasonalImportReport(
        rows_read=parsed.rows_read,
        inserted=inserted,
        updated=updated,
        unchanged=unchanged,
        rejected=len(rejected_rows),
        linked_products=linked_products,
        rejected_rows=rejected_rows,
    )
