"""Pure parsing of the seasonal produce CSV (no database, no framework).

Supported layouts, detected from the header row:

* new:    ``name_fr,name_ar,produce_type,months``   (``name_ar`` is ignored for now)
* legacy: ``name,type,months[,source]``

Columns are located by header name, so extra or reordered columns are tolerated.
Without a header the legacy positional layout is assumed, except when the first data
row clearly looks like the new layout (its 3rd cell is a produce type, its 2nd is not).
"""

import csv
import io
from dataclasses import dataclass, field

from app.domain.seasonality import (
    clean_display_name,
    normalize_produce_name,
    normalize_produce_type,
    parse_months_to_mask,
)

MAX_NAME_LENGTH = 150

NAME_HEADERS = {"name", "nom", "produce", "produit", "name_fr", "nom_fr"}
TYPE_HEADERS = {"type", "produce_type", "type_produit"}
MONTHS_HEADERS = {"months", "mois"}
SOURCE_HEADERS = {"source"}


class SeasonCsvFormatError(ValueError):
    """The header row does not allow the file to be read at all."""


@dataclass(frozen=True)
class _Layout:
    name: int
    type: int
    months: int
    source: int | None
    label: str

    @property
    def min_columns(self) -> int:
        return max(self.name, self.type, self.months) + 1


LEGACY_LAYOUT = _Layout(name=0, type=1, months=2, source=3, label="name,type,months")
NEW_LAYOUT = _Layout(
    name=0, type=2, months=3, source=None, label="name_fr,name_ar,produce_type,months"
)


@dataclass(frozen=True)
class ParsedSeasonRow:
    line: int
    display: str
    normalized: str
    produce_type: str  # "FRUIT" | "VEGETABLE" | "OTHER"
    months_mask: int
    source: str | None


@dataclass(frozen=True)
class RejectedSeasonRow:
    line: int
    raw: str
    reason: str


@dataclass
class ParsedSeasonCsv:
    rows_read: int = 0
    rows: list[ParsedSeasonRow] = field(default_factory=list)
    rejected: list[RejectedSeasonRow] = field(default_factory=list)


def _is_valid_type(raw: str) -> bool:
    try:
        normalize_produce_type(raw)
    except ValueError:
        return False
    return True


def _layout_from_header(header: list[str]) -> _Layout:
    names = [cell.strip().lower() for cell in header]

    def first(candidates: set[str]) -> int | None:
        return next((i for i, n in enumerate(names) if n in candidates), None)

    name_i, type_i, months_i = first(NAME_HEADERS), first(TYPE_HEADERS), first(MONTHS_HEADERS)
    if name_i is None or type_i is None or months_i is None:
        raise SeasonCsvFormatError(
            "CSV header must contain a name column (name or name_fr), a type column "
            "(type or produce_type) and a months column; found: " + ",".join(names)
        )
    layout = _Layout(
        name=name_i,
        type=type_i,
        months=months_i,
        source=first(SOURCE_HEADERS),
        label="",
    )
    label = ",".join(n for n in names[: layout.min_columns])
    return _Layout(layout.name, layout.type, layout.months, layout.source, label)


def _is_header(row: list[str]) -> bool:
    names = {cell.strip().lower() for cell in row}
    if row[0].strip().lower() in NAME_HEADERS:
        return True
    return bool(names & NAME_HEADERS and names & TYPE_HEADERS and names & MONTHS_HEADERS)


def _layout_without_header(first_row: list[str]) -> _Layout:
    if len(first_row) >= 4 and not _is_valid_type(first_row[1]) and _is_valid_type(first_row[2]):
        return NEW_LAYOUT
    return LEGACY_LAYOUT


def parse_seasonal_csv(csv_text: str) -> ParsedSeasonCsv:
    """Parse and validate every row. Raises SeasonCsvFormatError on an unusable header."""
    reader = csv.reader(io.StringIO(csv_text.lstrip("\ufeff")))
    result = ParsedSeasonCsv()
    layout: _Layout | None = None

    for line_no, row in enumerate(reader, start=1):
        if not row or all(not cell.strip() for cell in row):
            continue

        if layout is None:  # first non-empty row decides the layout
            if _is_header(row):
                layout = _layout_from_header(row)
                continue
            layout = _layout_without_header(row)

        result.rows_read += 1
        raw = ",".join(row)

        def reject(reason: str, _line: int = line_no, _raw: str = raw) -> None:
            result.rejected.append(RejectedSeasonRow(line=_line, raw=_raw, reason=reason))

        if len(row) < layout.min_columns:
            reject(f"expected at least {layout.min_columns} columns ({layout.label})")
            continue

        raw_name = row[layout.name].strip()
        if not raw_name:
            reject("empty name")
            continue
        if len(raw_name) > MAX_NAME_LENGTH:
            reject(f"name too long (max {MAX_NAME_LENGTH} characters)")
            continue

        try:
            produce_type = normalize_produce_type(row[layout.type].strip())
            months_mask = parse_months_to_mask(row[layout.months].strip())
        except ValueError as exc:
            reject(str(exc))
            continue

        source = None
        if layout.source is not None and len(row) > layout.source:
            source = row[layout.source].strip() or None

        result.rows.append(
            ParsedSeasonRow(
                line=line_no,
                display=clean_display_name(raw_name),
                normalized=normalize_produce_name(raw_name),
                produce_type=produce_type,
                months_mask=months_mask,
                source=source,
            )
        )
    return result
