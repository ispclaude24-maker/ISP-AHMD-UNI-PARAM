import csv
from pathlib import Path

from .invoice import Invoice, parse_date, parse_money

COLUMNS = ("supplier_name", "gstin", "invoice_no", "invoice_date", "taxable_value", "tax_amount")


def _rows(path: Path) -> list[dict]:
    if path.suffix.lower() in (".xlsx", ".xls"):
        import pandas as pd
        frame = pd.read_excel(path, dtype=str).fillna("")
        return frame.to_dict("records")
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def load_purchase_register(path) -> list[Invoice]:
    """Read a purchase register (CSV or Excel) with the columns in COLUMNS."""
    path = Path(path)
    rows = _rows(path)
    if rows:
        missing = [c for c in COLUMNS if c not in {k.strip().lower() for k in rows[0]}]
        if missing:
            raise ValueError(f"{path.name}: missing columns {', '.join(missing)}")
    invoices = []
    for n, raw in enumerate(rows, start=2):  # row 1 is the header
        row = {k.strip().lower(): str(v).strip() for k, v in raw.items()}
        try:
            invoices.append(Invoice(
                gstin=row["gstin"].upper(), supplier_name=row["supplier_name"],
                number=row["invoice_no"], date=parse_date(row["invoice_date"]),
                taxable_value=parse_money(row["taxable_value"]), tax=parse_money(row["tax_amount"])))
        except ValueError as e:
            raise ValueError(f"{path.name} row {n}: {e}") from None
    return invoices
