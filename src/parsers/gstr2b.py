import json
from decimal import Decimal
from pathlib import Path

from .invoice import Invoice, parse_date, parse_money


def load_gstr2b(path) -> list[Invoice]:
    """Read the b2b section of a GSTR-2B JSON downloaded from the GST portal."""
    path = Path(path)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        suppliers = data["data"]["docdata"]["b2b"]
    except (json.JSONDecodeError, KeyError, TypeError):
        raise ValueError(f"{path.name}: not a GSTR-2B file (expected data.docdata.b2b)") from None
    invoices = []
    for supplier in suppliers:
        for inv in supplier.get("inv", []):
            if inv.get("itcavl", "Y") != "Y":
                continue  # the portal says no credit is available on this invoice
            try:
                tax = sum((parse_money(inv.get(k, 0)) for k in ("igst", "cgst", "sgst", "cess")), Decimal(0))
                invoices.append(Invoice(
                    gstin=supplier["ctin"].strip().upper(), supplier_name=supplier.get("trdnm", ""),
                    number=inv["inum"], date=parse_date(inv["dt"]),
                    taxable_value=parse_money(inv["txval"]), tax=tax))
            except (KeyError, ValueError) as e:
                raise ValueError(f"{path.name}: invoice {inv.get('inum', '?')}: {e}") from None
    return invoices
