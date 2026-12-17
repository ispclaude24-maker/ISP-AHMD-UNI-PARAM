"""Turns the matching engine's results into independent evidence items M1, M2, ..."""

from decimal import Decimal
from pathlib import Path

from matching import MATCHED, MISSING_IN_BOOKS, MatchResult, reconcile
from parsers import load_gstr2b, load_purchase_register

from .data import EvidenceItem

SOURCE = "Matching engine (purchase register vs GSTR-2B)"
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


def match_evidence(register: Path, gstr2b: Path) -> list[EvidenceItem]:
    return evidence_from_results(reconcile(load_purchase_register(register), load_gstr2b(gstr2b)))
