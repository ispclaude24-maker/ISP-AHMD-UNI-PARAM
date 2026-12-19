import re
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

DATE_FORMATS = ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%d.%m.%Y", "%Y/%m/%d", "%d-%b-%Y", "%d %b %Y",
                "%d-%B-%Y", "%d %B %Y", "%d/%m/%y", "%d-%m-%y", "%d-%b-%y")


@dataclass(frozen=True)
class Invoice:
    """One supplier invoice as recorded in one source (the books or GSTR-2B)."""
    gstin: str
    supplier_name: str
    number: str
    date: date
    taxable_value: Decimal
    tax: Decimal  # total GST on the invoice: the input tax credit it carries


def parse_date(text: str) -> date:
    text = re.sub(r"\s+00:00:00$", "", text.strip())  # Excel date cells arrive as '2026-03-05 00:00:00'
    text = re.sub(r"[,]+", " ", text.replace("Sept", "Sep"))
    text = re.sub(r"\s+", " ", text)
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(text.strip(), fmt).date()
        except ValueError:
            pass
    raise ValueError(f"unrecognised date {text!r}")


def parse_money(value) -> Decimal:
    try:
        text = re.sub(r"(?i)^\s*(₹|rs\.?|inr)\s*", "", str(value))
        return Decimal(text.replace(",", "").strip())
    except InvalidOperation:
        raise ValueError(f"not a number: {value!r}") from None
