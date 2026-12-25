"""Generates docs/class_diagram.mmd directly from the SQLAlchemy ORM models."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.models import Base  # noqa: E402


def generate() -> str:
    lines = ["classDiagram"]
    for table in Base.metadata.sorted_tables:
        lines.append(f"  class {table.name} {{")
        for col in table.columns:
            pk = " PK" if col.primary_key else ""
            fk = " FK" if col.foreign_keys else ""
            lines.append(f"    +{col.type} {col.name}{pk}{fk}")
        lines.append("  }")
    for table in Base.metadata.sorted_tables:
        for fk in table.foreign_keys:
            lines.append(f"  {fk.column.table.name} ||--o{{ {table.name} : {fk.parent.name}")
    return "\n".join(lines) + "\n"


def main() -> None:
    out = Path(__file__).resolve().parents[1] / "docs" / "class_diagram.mmd"
    out.write_text(generate(), encoding="utf-8")
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()
