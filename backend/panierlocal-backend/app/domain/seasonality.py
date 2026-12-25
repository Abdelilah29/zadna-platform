import re
import unicodedata

MIN_MONTHS_MASK = 1
MAX_MONTHS_MASK = 4095

MONTH_ALIASES: dict[str, int] = {
    "1": 1,
    "01": 1,
    "jan": 1,
    "janv": 1,
    "janvier": 1,
    "january": 1,
    "2": 2,
    "02": 2,
    "fev": 2,
    "fevr": 2,
    "fevrier": 2,
    "feb": 2,
    "february": 2,
    "3": 3,
    "03": 3,
    "mar": 3,
    "mars": 3,
    "march": 3,
    "4": 4,
    "04": 4,
    "avr": 4,
    "avril": 4,
    "apr": 4,
    "april": 4,
    "5": 5,
    "05": 5,
    "mai": 5,
    "may": 5,
    "6": 6,
    "06": 6,
    "juin": 6,
    "jun": 6,
    "june": 6,
    "7": 7,
    "07": 7,
    "juil": 7,
    "juill": 7,
    "juillet": 7,
    "jul": 7,
    "july": 7,
    "8": 8,
    "08": 8,
    "aou": 8,
    "aout": 8,
    "aug": 8,
    "august": 8,
    "9": 9,
    "09": 9,
    "sep": 9,
    "sept": 9,
    "septembre": 9,
    "september": 9,
    "10": 10,
    "oct": 10,
    "octobre": 10,
    "october": 10,
    "11": 11,
    "nov": 11,
    "novembre": 11,
    "november": 11,
    "12": 12,
    "dec": 12,
    "decembre": 12,
    "december": 12,
}

PRODUCE_TYPE_ALIASES: dict[str, str] = {
    "fruit": "FRUIT",
    "fruits": "FRUIT",
    "vegetable": "VEGETABLE",
    "vegetables": "VEGETABLE",
    "legume": "VEGETABLE",
    "legumes": "VEGETABLE",
    "other": "OTHER",
    "autre": "OTHER",
    "autres": "OTHER",
}


def strip_accents(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def normalize_produce_name(name: str) -> str:
    cleaned = strip_accents(name).strip().lower()
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned


def clean_display_name(name: str) -> str:
    collapsed = re.sub(r"\s+", " ", name.strip())
    if not collapsed:
        return ""
    return collapsed[0].upper() + collapsed[1:].lower()


def normalize_produce_type(raw: str) -> str:
    key = normalize_produce_name(raw)
    if key in PRODUCE_TYPE_ALIASES:
        return PRODUCE_TYPE_ALIASES[key]
    raise ValueError(f"invalid produce_type: {raw}")


def month_to_bit(month: int) -> int:
    if month < 1 or month > 12:
        raise ValueError(f"month out of range: {month}")
    return 1 << (month - 1)


def is_in_season(months_mask: int | None, month: int) -> bool:
    if months_mask is None:
        return False
    if months_mask < MIN_MONTHS_MASK or months_mask > MAX_MONTHS_MASK:
        return False
    return bool(months_mask & month_to_bit(month))


def _parse_single_month(token: str) -> int:
    norm = normalize_produce_name(token).rstrip(".")
    if norm in MONTH_ALIASES:
        return MONTH_ALIASES[norm]
    raise ValueError(f"invalid month: {token.strip()}")


def parse_months_to_mask(raw: str) -> int:
    if not raw or not raw.strip():
        raise ValueError("empty months")
    text = raw.strip()
    norm_all = normalize_produce_name(text)
    if norm_all in {"toute l'annee", "toute lannee", "all", "1-12"}:
        return MAX_MONTHS_MASK

    mask = 0
    parts = re.split(r"[,;/|]+", text)
    for part in parts:
        token = part.strip()
        if not token:
            continue
        if "-" in token:
            bounds = [b.strip() for b in token.split("-", 1)]
            if len(bounds) != 2 or not bounds[0] or not bounds[1]:
                raise ValueError(f"invalid month range: {token}")
            start = _parse_single_month(bounds[0])
            end = _parse_single_month(bounds[1])
            if start <= end:
                for m in range(start, end + 1):
                    mask |= month_to_bit(m)
            else:
                # Wrap-around season, e.g. nov-fev (11, 12, 1, 2)
                for m in range(start, 13):
                    mask |= month_to_bit(m)
                for m in range(1, end + 1):
                    mask |= month_to_bit(m)
        else:
            m = _parse_single_month(token)
            mask |= month_to_bit(m)

    if mask < MIN_MONTHS_MASK or mask > MAX_MONTHS_MASK:
        raise ValueError(f"invalid months: {raw}")
    return mask
