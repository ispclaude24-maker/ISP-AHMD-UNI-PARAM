"""Turns the matching engine's results into independent evidence items M1, M2, ..."""

from decimal import Decimal
from pathlib import Path

from matching import MATCHED, MISSING_IN_BOOKS, MatchResult, reconcile
from parsers import load_gstr2b, load_purchase_register
from parsers.gstr2b import borrower_gstin
from parsers.ocr import describe, scan_folder

from .data import EvidenceItem

SOURCE = "Matching engine (purchase register vs GSTR-2B)"
MATCH_GAP_PCT = 10.0  # credit in the books that GSTR-2B does not back, as % of credit in the books
SUPPLIER_SHARE_PCT = 25.0  # a supplier behind more than this share of unbacked credit gets its own item


def _rs(x: Decimal) -> str:
    return f"Rs {x:,.0f}"


def evidence_from_results(results: list[MatchResult]) -> list[EvidenceItem]:
    items: list[str] = []
    matched = [r for r in results if r.classification == MATCHED]
    items.append(f"{len(results)} invoices compared; {len(matched)} matched.")

    by_class: dict[str, list[MatchResult]] = {}
    for r in results:
        if r.classification != MATCHED:
            by_class.setdefault(r.classification, []).append(r)
    for cls, rs in by_class.items():
        if cls == MISSING_IN_BOOKS:
            value = sum((r.portal.tax for r in rs), Decimal(0))
            items.append(f"{cls[0].upper() + cls[1:]}: {len(rs)} invoice(s) in GSTR-2B carrying {_rs(value)} of credit "
                         f"that the purchase register does not show.")
        else:
            value = sum((r.itc_at_risk for r in rs), Decimal(0))
            numbers = ", ".join(r.book.number for r in rs)
            items.append(f"{cls[0].upper() + cls[1:]}: {len(rs)} invoice(s), {_rs(value)} of credit in the books not backed "
                         f"by GSTR-2B ({numbers}).")

    unbacked = sum((r.itc_at_risk for r in results), Decimal(0))
    if unbacked > 0:
        by_supplier: dict[str, list[MatchResult]] = {}
        for r in results:
            if r.itc_at_risk > 0:
                by_supplier.setdefault(r.book.gstin, []).append(r)
        ranked = sorted(by_supplier.items(), key=lambda kv: -sum(r.itc_at_risk for r in kv[1]))
        for gstin, rs in ranked:
            value = sum((r.itc_at_risk for r in rs), Decimal(0))
            share = float(value / unbacked * 100)
            if share > SUPPLIER_SHARE_PCT:
                items.append(f"Supplier {rs[0].book.supplier_name} ({gstin}) is behind {share:.0f}% of the "
                             f"unbacked credit: {_rs(value)} across {len(rs)} invoice(s).")

    return [EvidenceItem(f"M{i}", SOURCE, text) for i, text in enumerate(items, 1)]


def match_flags(results: list[MatchResult]) -> list[str]:
    """Red flags from the books themselves, so a case whose monthly figures look clean but whose
    invoices are not in GSTR-2B still gets investigated."""
    in_books = sum((r.book.tax for r in results if r.book), Decimal(0))
    at_risk = sum((r.itc_at_risk for r in results), Decimal(0))
    if in_books <= 0:
        return []
    pct = float(at_risk / in_books * 100)
    if pct <= MATCH_GAP_PCT:
        return []
    return [f"The matching engine found {_rs(at_risk)} of the {_rs(in_books)} credit in the books ({pct:.0f}%) "
            f"not backed by GSTR-2B (limit {MATCH_GAP_PCT:.0f}%)."]


def match_evidence(register: Path | None, gstr2b: Path, scans: Path | None = None
                   ) -> tuple[list[EvidenceItem], list[str], list[str]]:
    """Match the books against GSTR-2B. The books are the purchase register plus any scanned invoices
    (read by OCR). Returns the evidence items, red flags from the match, and notes on scans to check."""
    books = load_purchase_register(register) if register else []
    notes: list[str] = []
    if scans:
        results = scan_folder(scans, buyer_gstin=borrower_gstin(gstr2b))
        books += [r.invoice for r in results if r.invoice]
        notes = describe(results)
        if results:
            notes.insert(0, f"{len(results)} scanned invoice(s) read by OCR; "
                            f"{sum(r.invoice is not None for r in results)} used in matching.")
    results = reconcile(books, load_gstr2b(gstr2b))
    return evidence_from_results(results), match_flags(results), notes
