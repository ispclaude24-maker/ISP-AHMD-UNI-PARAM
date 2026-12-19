"""OCR: the field extractor is tested on fixed text lines (fast); one test runs the real OCR engine."""
import importlib.util
import shutil
from decimal import Decimal

import pytest

from agent.cli import prepare
from parsers.invoice import parse_date, parse_money
from parsers.ocr import Line, extract_invoice, gstin_checksum_ok

from conftest import BORROWERS, make_invoice_image

# A GSTIN with a valid check digit (the sample data uses made-up ones that do not have one).
GOOD = "27AAPFU0939F1ZV"

TYPED = [
    "TAX INVOICE",
    "From: Patel Polymers",
    f"GSTIN: {GOOD}",
    "Invoice No: PP-301",
    "Date: 03-03-2026",
    "Taxable Value   1,00,000.00",
    "CGST @ 9%   9,000.00",
    "SGST @ 9%   9,000.00",
    "Grand Total   1,18,000.00",
]


def lines(texts, conf=0.99):
    return [Line(t, conf) for t in texts]


def test_checksum_accepts_real_gstin_and_rejects_a_misread():
    assert gstin_checksum_ok(GOOD)
    assert not gstin_checksum_ok("27AAPFU0939F1ZW")


def test_clean_invoice_is_read_without_warnings():
    r = extract_invoice(lines(TYPED))
    assert r.warnings == [] and not r.needs_review
    i = r.invoice
    assert (i.gstin, i.number, str(i.date)) == (GOOD, "PP-301", "2026-03-03")
    assert (i.taxable_value, i.tax, i.supplier_name) == (Decimal("100000.00"), Decimal("18000.00"), "Patel Polymers")


def test_a_misread_digit_is_caught_by_the_total_check():
    bad = [t.replace("1,18,000.00", "1,19,000.00") for t in TYPED]
    r = extract_invoice(lines(bad))
    assert r.needs_review and any("not the total" in w for w in r.warnings)


def test_missing_gstin_leaves_the_invoice_out():
    r = extract_invoice(lines([t for t in TYPED if "GSTIN" not in t]))
    assert r.invoice is None and r.needs_review


def test_borrowers_own_gstin_is_not_taken_as_the_supplier():
    buyer = "24AAACS4821K1ZG"
    r = extract_invoice(lines(TYPED + [f"Bill to GSTIN: {buyer}"]), buyer_gstin=buyer)
    assert r.invoice.gstin == GOOD and r.warnings == []


def test_ocr_letter_for_digit_swap_in_gstin_is_repaired():
    r = extract_invoice(lines([t.replace(GOOD, GOOD.replace("0", "O")) for t in TYPED]))
    assert r.invoice.gstin == GOOD


def test_low_confidence_is_flagged():
    r = extract_invoice(lines(TYPED, conf=0.6))
    assert r.invoice is not None and any("confidence" in w for w in r.warnings)


def test_tax_rate_is_not_mistaken_for_the_amount():
    r = extract_invoice(lines([t for t in TYPED if "CGST" not in t and "SGST" not in t] + ["IGST @ 18%   18,000.00"]))
    assert r.invoice.tax == Decimal("18000.00")


def test_more_date_and_money_formats():
    assert str(parse_date("05-Mar-2026")) == "2026-03-05"
    assert str(parse_date("2026-03-05 00:00:00")) == "2026-03-05"
    assert str(parse_date("5 March 2026")) == "2026-03-05"
    assert parse_money("₹1,18,000.00") == Decimal("118000.00")
    assert parse_money("Rs. 500") == Decimal("500")


@pytest.mark.skipif(not importlib.util.find_spec("rapidocr"), reason="OCR extra not installed")
def test_real_ocr_reads_a_typed_invoice_and_feeds_the_matcher(tmp_path):
    case = tmp_path / "scanned"
    shutil.copytree(BORROWERS / "clean", case)
    (case / "scans").mkdir()
    make_invoice_image(case / "scans" / "pp301.png", TYPED)
    (case / "gstr2b.json").write_text(
        '{"data": {"gstin": "24KKKPK1234K1Z5", "docdata": {"b2b": [{"ctin": "%s", "trdnm": "Patel Polymers", "inv": '
        '[{"inum": "PP-301", "dt": "03-03-2026", "val": 118000, "txval": 100000, "igst": 0, "cgst": 9000, '
        '"sgst": 9000, "itcavl": "Y"}]}]}}}' % GOOD)
    result = prepare(case).result
    assert result is not None  # clean figures: no question for Claude
    assert "1 invoices compared; 1 matched" in result.report
    assert "Scanned invoices to check" in result.report


def test_garbled_gstin_split_by_a_space_is_recovered():
    # Tesseract-style misread: "...H1Z4" came out as "H 174"
    r = extract_invoice(lines([t.replace(f"GSTIN: {GOOD}", "GSTIN: 27AAPFU0939F 1Z V".replace("1Z V", "1ZV")) for t in TYPED]))
    assert r.invoice.gstin == GOOD
    r = extract_invoice(lines([t.replace(GOOD, "27AAPFU0939F 17V") for t in TYPED]))
    assert r.invoice.gstin == GOOD


def test_look_alike_invoice_numbers_still_match():
    from datetime import date
    from decimal import Decimal
    from matching import MATCHED, reconcile
    from parsers import Invoice
    book = Invoice(GOOD, "P", "0S-221", date(2026, 3, 12), Decimal(500000), Decimal(90000))  # OCR read O as 0
    portal = Invoice(GOOD, "P", "OS-221", date(2026, 3, 12), Decimal(500000), Decimal(90000))
    (result,) = reconcile([book], [portal])
    assert result.classification == MATCHED and "differs" in result.reason
