from pathlib import Path

import pytest

from app.domain.seasonal_csv import SeasonCsvFormatError, parse_seasonal_csv
from app.domain.seasonality import is_in_season

pytestmark = pytest.mark.unit

ROOT = Path(__file__).resolve().parents[2]


def _mask(*months: int) -> int:
    return sum(1 << (m - 1) for m in months)


# --------------------------------------------------------------------- new format
def test_new_format_uses_name_fr_type_and_months_and_ignores_name_ar() -> None:
    text = "name_fr,name_ar,produce_type,months\nTomate,طماطم,VEGETABLE,5;6;7;8;9;10\n"
    parsed = parse_seasonal_csv(text)

    assert parsed.rows_read == 1 and parsed.rejected == []
    (row,) = parsed.rows
    assert row.display == "Tomate"
    assert row.normalized == "tomate"
    assert row.produce_type == "VEGETABLE"  # not the Arabic name
    assert row.months_mask == _mask(5, 6, 7, 8, 9, 10)
    assert row.source is None
    assert "طماطم" not in (row.display, row.normalized)


def test_new_format_normalizes_spaces_case_and_accents() -> None:
    text = "name_fr,name_ar,produce_type,months\n  clémentine  ,x,fruit,11;12;1;2\n"
    (row,) = parse_seasonal_csv(text).rows
    assert row.display == "Clémentine"
    assert row.normalized == "clementine"
    assert row.produce_type == "FRUIT"
    assert is_in_season(row.months_mask, 12) and is_in_season(row.months_mask, 1)
    assert not is_in_season(row.months_mask, 6)


def test_new_format_invalid_rows_are_rejected_with_reasons() -> None:
    text = (
        "name_fr,name_ar,produce_type,months\n"
        "Tomate,طماطم,VEGETABLE,5;6\n"
        ",بدون اسم,VEGETABLE,1;2\n"
        "Mauvais Mois,x,FRUIT,13;14\n"
        "Type Inconnu,x,UNKNOWN,5;6\n"
        "Trop Court,x\n"
        "Mois Vide,x,FRUIT,\n"
    )
    parsed = parse_seasonal_csv(text)

    assert parsed.rows_read == 6
    assert [r.display for r in parsed.rows] == ["Tomate"]
    reasons = {r.line: r.reason for r in parsed.rejected}
    assert reasons[3] == "empty name"
    assert reasons[4] == "invalid month: 13"
    assert reasons[5] == "invalid produce_type: UNKNOWN"
    assert reasons[6].startswith("expected at least 4 columns")
    assert reasons[7] == "empty months"
    assert len(parsed.rejected) == 5


def test_demo_file_seasons_dirty_csv() -> None:
    parsed = parse_seasonal_csv((ROOT / "data" / "seasons_dirty.csv").read_text(encoding="utf-8"))

    assert parsed.rows_read == 19
    assert len(parsed.rows) == 16
    assert sorted(r.reason for r in parsed.rejected) == [
        "empty name",
        "invalid month: 13",
        "invalid produce_type: UNKNOWN",
    ]
    # "Tomate" and "  tomate " collapse to the same normalized name
    assert [r.normalized for r in parsed.rows].count("tomate") == 2
    assert {r.produce_type for r in parsed.rows} == {"FRUIT", "VEGETABLE"}
    assert parsed.rows[0].months_mask == _mask(5, 6, 7, 8, 9, 10)


def test_bom_is_ignored() -> None:
    text = "\ufeffname_fr,name_ar,produce_type,months\nFraise,x,FRUIT,3;4;5;6\n"
    parsed = parse_seasonal_csv(text)
    assert len(parsed.rows) == 1 and parsed.rejected == []


# ------------------------------------------------------------------- legacy format
def test_legacy_format_with_header_and_source() -> None:
    text = "name,type,months,source\nMelon,fruit,juin-sept,ministere.csv\nCarotte,legume,1-5,\n"
    parsed = parse_seasonal_csv(text)

    assert parsed.rejected == []
    melon, carotte = parsed.rows
    assert (melon.normalized, melon.produce_type) == ("melon", "FRUIT")
    assert melon.months_mask == _mask(6, 7, 8, 9)
    assert melon.source == "ministere.csv"
    assert carotte.produce_type == "VEGETABLE"
    assert carotte.source is None  # empty source cell: caller falls back to the file name


def test_legacy_format_without_header() -> None:
    parsed = parse_seasonal_csv("Melon,fruit,juin-sept\nPoivron,VEGETABLE,6;7;8\n")
    assert parsed.rows_read == 2 and parsed.rejected == []
    assert [r.display for r in parsed.rows] == ["Melon", "Poivron"]


def test_legacy_format_invalid_rows() -> None:
    text = (
        "name,type,months\nOk,fruit,3\n,fruit,3\nPas Bon,fruit,xyz\nTrop Court,fruit\nBad,rock,3\n"
    )
    parsed = parse_seasonal_csv(text)

    assert [r.display for r in parsed.rows] == ["Ok"]
    reasons = {r.line: r.reason for r in parsed.rejected}
    assert reasons[3] == "empty name"
    assert reasons[4] == "invalid month: xyz"
    assert reasons[5] == "expected at least 3 columns (name,type,months)"
    assert reasons[6] == "invalid produce_type: rock"


def test_legacy_format_four_columns_with_valid_type_in_second_cell_stays_legacy() -> None:
    parsed = parse_seasonal_csv("Melon,fruit,juin-sept,source.csv\n")
    (row,) = parsed.rows
    assert row.source == "source.csv" and row.produce_type == "FRUIT"


# ---------------------------------------------------------- detection and robustness
def test_headerless_new_format_is_detected() -> None:
    parsed = parse_seasonal_csv("Tomate,طماطم,VEGETABLE,5;6;7\nFraise,فراولة,FRUIT,3;4\n")
    assert [r.display for r in parsed.rows] == ["Tomate", "Fraise"]
    assert parsed.rejected == []


def test_columns_are_found_by_header_name_even_when_name_is_not_first() -> None:
    parsed = parse_seasonal_csv("months,produce_type,name_ar,name_fr\n5;6,FRUIT,x,Fraise\n")
    (row,) = parsed.rows
    assert (row.display, row.produce_type, row.months_mask) == ("Fraise", "FRUIT", _mask(5, 6))
    assert parsed.rows_read == 1 and parsed.rejected == []


def test_reordered_header_starting_with_name() -> None:
    parsed = parse_seasonal_csv("name_fr,months,produce_type,name_ar\nFraise,3;4,FRUIT,x\n")
    (row,) = parsed.rows
    assert (row.display, row.produce_type, row.months_mask) == ("Fraise", "FRUIT", _mask(3, 4))


def test_header_missing_required_columns_raises() -> None:
    with pytest.raises(SeasonCsvFormatError):
        parse_seasonal_csv("name_fr,name_ar\nTomate,x\n")


def test_name_longer_than_column_is_rejected() -> None:
    parsed = parse_seasonal_csv(f"name,type,months\n{'a' * 151},fruit,3\n")
    assert parsed.rows == []
    assert parsed.rejected[0].reason.startswith("name too long")


def test_blank_lines_and_empty_file() -> None:
    assert parse_seasonal_csv("").rows_read == 0
    parsed = parse_seasonal_csv("\n\nname_fr,name_ar,produce_type,months\n\nFigue,x,FRUIT,8;9\n\n")
    assert parsed.rows_read == 1 and len(parsed.rows) == 1
