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
    docdata = data["data"]["docdata"]
    invoices = []

    def read(supplier, doc, number_keys, date_keys, sign=1):
        """One document of a section. Credit notes carry a minus sign: they take credit away."""
        if doc.get("itcavl", "Y") != "Y":
            return  # the portal says no credit is available on this document
        number = next((doc[k] for k in number_keys if k in doc), None)
        when = next((doc[k] for k in date_keys if k in doc), None)
        try:
            if number is None or when is None:
                raise KeyError("number or date")
            tax = sum((parse_money(doc.get(k, 0)) for k in ("igst", "cgst", "sgst", "cess")), Decimal(0))
            invoices.append(Invoice(
                gstin=supplier["ctin"].strip().upper(), supplier_name=supplier.get("trdnm", ""),
                number=number, date=parse_date(when),
                taxable_value=sign * parse_money(doc["txval"]), tax=sign * tax))
        except (KeyError, ValueError) as e:
            raise ValueError(f"{path.name}: document {number or '?'}: {e}") from None

    amended = set()  # (supplier, original invoice number): replaced by an amended invoice in b2ba
    for supplier in docdata.get("b2ba", []):
        for inv in supplier.get("inv", []):
            if "oinum" in inv:
                amended.add((supplier["ctin"].strip().upper(), inv["oinum"]))
    for supplier in suppliers:
        for inv in supplier.get("inv", []):
            if (supplier["ctin"].strip().upper(), inv.get("inum")) not in amended:
                read(supplier, inv, ("inum",), ("dt",))
    for supplier in docdata.get("b2ba", []):
        for inv in supplier.get("inv", []):
            read(supplier, inv, ("inum",), ("dt", "idt"))
    for supplier in docdata.get("cdnr", []):
        for note in supplier.get("nt", []):
            debit = str(note.get("ntty", note.get("typ", "C"))).upper().startswith("D")
            read(supplier, note, ("ntnum", "nt_num"), ("ntdt", "nt_dt", "dt"), 1 if debit else -1)
    return invoices


def borrower_gstin(path) -> str | None:
    """The GSTIN the GSTR-2B was issued to (the borrower), if the file states it."""
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))["data"]["gstin"].strip().upper()
    except (OSError, json.JSONDecodeError, KeyError, TypeError, AttributeError):
        return None
