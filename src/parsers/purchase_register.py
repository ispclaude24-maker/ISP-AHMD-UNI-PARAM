import csv
from decimal import Decimal
from pathlib import Path

from .invoice import Invoice, parse_date, parse_money

COLUMNS = ("supplier_name", "gstin", "invoice_no", "invoice_date", "taxable_value", "tax_amount")

# Other names the same column goes by in Tally, Busy, Zoho and hand-made sheets (matched in lower case).
ALIASES = {
    "supplier_name": ("supplier_name", "party name", "supplier name", "supplier", "party", "name of supplier", "ledger name", "vendor", "vendor name", "account name", "particulars"),
    "gstin": ("gstin", "party gstin", "supplier gstin", "gstin/uin", "gstin of supplier", "gst no", "gstin no", "vendor gstin", "gst number", "gstn"),
    "invoice_no": ("invoice_no", "bill no.", "bill no", "invoice number", "invoice no", "inv no", "inv no.",
                   "voucher no", "voucher no.", "vch no", "vch no.", "vch. no.", "vch/bill no", "bill number",
                   "document no", "doc no", "doc no.", "invoice #", "inv. no.", "inv. no", "supplier invoice no",
                   "supplier inv no", "ref no", "ref no."),
    "invoice_date": ("invoice_date", "bill dt", "bill dt.", "bill date", "invoice dt", "invoice date", "date", "inv date", "vch date", "vch dt", "document date", "doc date",
                     "date of invoice"),
    "taxable_value": ("taxable_value", "taxable value", "taxable amt", "taxable amount", "taxable", "taxable val", "assessable value", "basic value"),
    "tax_amount": ("tax_amount", "tax amount", "total tax", "tax", "gst amount", "total gst", "gst"),
}
TAX_PARTS = ("igst", "cgst", "sgst", "cess")  # used when there is no single tax column


def _rows(path: Path) -> list[dict]:
    if path.suffix.lower() in (".xlsx", ".xls"):
        import pandas as pd
        frame = pd.read_excel(path, dtype=str).fillna("")
        return frame.to_dict("records")
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def load_purchase_register(path) -> list[Invoice]:
    """Read a purchase register (CSV or Excel). The columns in COLUMNS, or their usual other names."""
    path = Path(path)
    rows = _rows(path)
    if not rows:
        return []
    header = {k.strip().lower() for k in rows[0]}
    col = {key: next((a for a in names if a in header), None) for key, names in ALIASES.items()}
    parts = [p for p in TAX_PARTS if p in header]
    missing = [k for k in COLUMNS if col[k] is None and not (k == "tax_amount" and parts)]
    if missing:
        raise ValueError(f"{path.name}: missing columns {', '.join(missing)}. "
                         f"Columns found: {', '.join(sorted(header))}")
    invoices = []
    for n, raw in enumerate(rows, start=2):  # row 1 is the header
        row = {k.strip().lower(): str(v).strip() for k, v in raw.items()}
        try:
            tax = (parse_money(row[col["tax_amount"]]) if col["tax_amount"]
                   else sum((parse_money(row[p]) for p in parts if row[p]), Decimal(0)))
            invoices.append(Invoice(
                gstin=row[col["gstin"]].upper().replace(" ", ""), supplier_name=row[col["supplier_name"]],
                number=row[col["invoice_no"]], date=parse_date(row[col["invoice_date"]]),
                taxable_value=parse_money(row[col["taxable_value"]]), tax=tax))
        except ValueError as e:
            raise ValueError(f"{path.name} row {n}: {e}") from None
    return invoices
