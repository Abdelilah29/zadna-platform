"""CLI to import seasonal produce CSV idempotently into PostgreSQL."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.db import SessionLocal
from app.services.seasonal_import_service import import_seasonal_csv


def main() -> None:
    csv_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("data/seasons_dirty.csv")
    text = csv_path.read_text(encoding="utf-8")
    db = SessionLocal()
    try:
        report = import_seasonal_csv(db, text, source_name=csv_path.name)
        print(report.model_dump_json(indent=2))
    finally:
        db.close()


if __name__ == "__main__":
    main()
