import json
from decimal import Decimal

import pytest

from parsers import load_gstr2b, load_purchase_register

from conftest import ITC_CASES


def test_register_loads_all_rows():
    inv = load_purchase_register(ITC_CASES / "march_2026" / "purchase_register.csv")
    assert len(inv) == 8
    assert inv[3].number == "BS-118" and inv[3].tax == Decimal("14400")


def test_gstr2b_sums_igst_cgst_sgst():
    inv = load_gstr2b(ITC_CASES / "march_2026" / "gstr2b.json")
    assert len(inv) == 8
    assert {i.number: i.tax for i in inv}["INV-001"] == Decimal("18000")


def test_register_missing_column_is_reported(tmp_path):
    p = tmp_path / "r.csv"
    p.write_text("supplier_name,gstin\nA,24AAAPA1111A1Z5\n")
    with pytest.raises(ValueError, match="missing columns"):
        load_purchase_register(p)


def test_register_bad_number_names_the_row(tmp_path):
    p = tmp_path / "r.csv"
    p.write_text("supplier_name,gstin,invoice_no,invoice_date,taxable_value,tax_amount\n"
                 "A,24AAAPA1111A1Z5,1,2026-03-01,abc,10\n")
    with pytest.raises(ValueError, match="row 2"):
        load_purchase_register(p)


def test_gstr2b_rejects_other_json(tmp_path):
    p = tmp_path / "x.json"
    p.write_text(json.dumps({"hello": 1}))
    with pytest.raises(ValueError, match="not a GSTR-2B"):
        load_gstr2b(p)


def test_gstr2b_skips_invoices_without_credit(tmp_path):
    p = tmp_path / "x.json"
    p.write_text(json.dumps({"data": {"docdata": {"b2b": [{"ctin": "24AAAPA1111A1Z5", "inv": [
        {"inum": "1", "dt": "01-03-2026", "txval": 100, "igst": 18, "itcavl": "N"}]}]}}}))
    assert load_gstr2b(p) == []


def test_register_accepts_busy_style_column_names(tmp_path):
    """A Busy export names the invoice number 'Vch No.' and the date 'Date'; the parser must not reject it."""
    f = tmp_path / "busy.csv"
    f.write_text("Party Name,GSTIN/UIN,Vch No.,Date,Taxable Value,IGST,CGST,SGST\n"
                 'Kiran Agro Inputs,24KKKPK1111K1Z1,KA/101,04-03-26,"6,00,000",0,"54,000","54,000"\n', encoding="utf-8")
    [inv] = load_purchase_register(f)
    assert inv.number == "KA/101" and inv.tax == Decimal("108000") and inv.taxable_value == Decimal("600000")
