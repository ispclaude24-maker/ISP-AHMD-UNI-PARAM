from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

DATE_FORMATS = ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y")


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
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(text.strip(), fmt).date()
        except ValueError:
            pass
    raise ValueError(f"unrecognised date {text!r}")


def parse_money(value) -> Decimal:
    try:
        return Decimal(str(value).replace(",", "").strip())
    except InvalidOperation:
        raise ValueError(f"not a number: {value!r}") from None
