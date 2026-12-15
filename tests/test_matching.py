from decimal import Decimal

from matching import (AMOUNT_MISMATCH, MATCHED, MISSING_IN_2B, MISSING_IN_BOOKS, WRONG_GSTIN,
                      normalize_number, reconcile, summarize)
from parsers import load_gstr2b, load_purchase_register

from conftest import ITC_CASES


def by_number(findings):
    return {(f.book or f.portal).number: f for f in findings}


def test_normalize_number_ignores_zeros_case_and_punctuation():
    assert normalize_number("0045/26") == normalize_number("45/26")
    assert normalize_number("inv-001") == normalize_number("INV 1")
    assert normalize_number("100") == "100"


def test_march_2026_covers_all_five_classes():
    findings = reconcile(load_purchase_register(ITC_CASES / "march_2026" / "purchase_register.csv"),
                         load_gstr2b(ITC_CASES / "march_2026" / "gstr2b.json"))
    f = by_number(findings)
    assert f["INV-001"].classification == MATCHED
    assert f["0045/26"].classification == MATCHED            # formatting difference only
    assert f["CT/2026/0317"].classification == MATCHED        # typo in 2B number, same amount
    assert "differs" in f["CT/2026/0317"].reason
    assert f["BS-118"].classification == AMOUNT_MISMATCH
    assert f["BS-118"].itc_at_risk == Decimal("2880")
    assert f["BS-118"].itc_claimable == Decimal("11520")
    assert f["CHM-77"].classification == MISSING_IN_2B
    assert f["CHM-77"].itc_at_risk == Decimal("13500")
    assert f["LG-3301"].classification == WRONG_GSTIN
    assert f["LG-3301"].itc_claimable == 0
    assert f["FT-902"].classification == MISSING_IN_BOOKS
    assert f["FT-902"].itc_at_risk == 0


def test_summary_totals_march_2026():
    findings = reconcile(load_purchase_register(ITC_CASES / "march_2026" / "purchase_register.csv"),
                         load_gstr2b(ITC_CASES / "march_2026" / "gstr2b.json"))
    s = summarize(findings)
    assert s.itc_in_books == Decimal("130500")
    assert s.itc_claimable + s.itc_deferred == s.itc_in_books
    assert s.itc_at_risk == Decimal("2880") + Decimal("13500") + Decimal("7200")
    assert sum(s.counts.values()) == len(findings)


def test_same_input_gives_same_findings():
    books = load_purchase_register(ITC_CASES / "march_2026" / "purchase_register.csv")
    portal = load_gstr2b(ITC_CASES / "march_2026" / "gstr2b.json")
    assert reconcile(books, portal) == reconcile(books, portal)


def test_rounding_difference_is_not_a_mismatch():
    from parsers import Invoice
    from datetime import date
    b = Invoice("24AAAPA1111A1Z5", "A", "1", date(2026, 3, 1), Decimal(1000), Decimal("180.00"))
    p = Invoice("24AAAPA1111A1Z5", "A", "1", date(2026, 3, 1), Decimal(1000), Decimal("179.50"))
    assert reconcile([b], [p])[0].classification == MATCHED


def test_dissimilar_invoice_is_not_force_matched():
    from parsers import Invoice
    from datetime import date
    b = Invoice("24AAAPA1111A1Z5", "A", "INV-100", date(2026, 3, 1), Decimal(1000), Decimal(180))
    p = Invoice("24AAAPA1111A1Z5", "A", "XYZ-999", date(2026, 3, 1), Decimal(1000), Decimal(180))
    assert {f.classification for f in reconcile([b], [p])} == {MISSING_IN_2B, MISSING_IN_BOOKS}
