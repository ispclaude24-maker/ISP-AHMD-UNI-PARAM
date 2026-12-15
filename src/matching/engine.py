"""Deterministic matching of the purchase register against GSTR-2B.

Same inputs always give the same findings. Claude never decides a classification or an amount
(see docs/adr/0002). Three passes, each over what the previous passes left unmatched:

1. same supplier GSTIN and same normalised invoice number;
2. same GSTIN and a similar invoice number (typos, year slips);
3. a different but similar GSTIN with the same invoice number and tax: the books have the
   wrong GSTIN.
Whatever is left is missing in 2B (books only) or missing in books (2B only).
"""

import re
from dataclasses import dataclass
from decimal import Decimal

from rapidfuzz import fuzz

from parsers import Invoice

MATCHED = "matched"
AMOUNT_MISMATCH = "amount mismatch"
MISSING_IN_2B = "missing in 2B"
MISSING_IN_BOOKS = "missing in books"
WRONG_GSTIN = "wrong GSTIN"

TOLERANCE = Decimal("1")   # rupees: rounding differences are not mismatches
NUMBER_SIMILARITY = 85     # rapidfuzz ratio, 0-100
GSTIN_SIMILARITY = 80


@dataclass(frozen=True)
class Finding:
    classification: str
    book: Invoice | None
    portal: Invoice | None      # the GSTR-2B side
    itc_claimable: Decimal      # credit safe to claim this month
    itc_at_risk: Decimal        # credit claimed (or about to be) that 2B does not support
    reason: str

    @property
    def itc_deferred(self) -> Decimal:
        """Credit on the books that should wait until the difference is resolved."""
        return self.book.tax - self.itc_claimable if self.book else Decimal(0)


@dataclass(frozen=True)
class Summary:
    counts: dict[str, int]
    itc_in_books: Decimal
    itc_claimable: Decimal
    itc_deferred: Decimal
    itc_at_risk: Decimal


def normalize_number(number: str) -> str:
    """'0045/26' and '45/26' are the same invoice: drop leading zeros, case and punctuation."""
    s = re.sub(r"(?<!\d)0+(?=\d)", "", number.upper())
    return re.sub(r"[^A-Z0-9]", "", s)


def _rs(x: Decimal) -> str:
    return f"Rs {x:,.2f}"


def _pair(book: Invoice, portal: Invoice, note: str = "") -> Finding:
    diff = book.tax - portal.tax
    claimable = min(book.tax, portal.tax)
    if abs(diff) <= TOLERANCE:
        return Finding(MATCHED, book, portal, claimable, Decimal(0), note or "Books and GSTR-2B agree.")
    reason = f"Books show {_rs(book.tax)} tax, GSTR-2B shows {_rs(portal.tax)}."
    return Finding(AMOUNT_MISMATCH, book, portal, claimable, max(Decimal(0), diff), (note + " " + reason).strip())


def reconcile(books: list[Invoice], portal: list[Invoice]) -> list[Finding]:
    findings: list[Finding] = []
    open_books = list(books)
    open_portal = list(portal)

    # Pass 1: exact GSTIN + normalised number.
    still_open = []
    for b in open_books:
        key = (b.gstin, normalize_number(b.number))
        hit = next((p for p in open_portal if (p.gstin, normalize_number(p.number)) == key), None)
        if hit:
            open_portal.remove(hit)
            findings.append(_pair(b, hit))
        else:
            still_open.append(b)
    open_books = still_open

    # Pass 2: same GSTIN, similar number.
    still_open = []
    for b in open_books:
        best, best_score = None, 0.0
        for p in open_portal:
            if p.gstin != b.gstin:
                continue
            score = fuzz.ratio(normalize_number(b.number), normalize_number(p.number))
            if score > best_score:
                best, best_score = p, score
        if best and best_score >= NUMBER_SIMILARITY:
            open_portal.remove(best)
            findings.append(_pair(b, best, f"Invoice number differs: books {b.number!r}, GSTR-2B {best.number!r}."))
        else:
            still_open.append(b)
    open_books = still_open

    # Pass 3: books carry a mistyped supplier GSTIN.
    still_open = []
    for b in open_books:
        hit = next((p for p in open_portal
                    if p.gstin != b.gstin
                    and fuzz.ratio(p.gstin, b.gstin) >= GSTIN_SIMILARITY
                    and fuzz.ratio(normalize_number(b.number), normalize_number(p.number)) >= NUMBER_SIMILARITY
                    and abs(p.tax - b.tax) <= TOLERANCE), None)
        if hit:
            open_portal.remove(hit)
            findings.append(Finding(
                WRONG_GSTIN, b, hit, Decimal(0), b.tax,
                f"Books record GSTIN {b.gstin}, but GSTR-2B has this invoice under {hit.gstin}."))
        else:
            still_open.append(b)

    for b in still_open:
        findings.append(Finding(MISSING_IN_2B, b, None, Decimal(0), b.tax,
                                "The supplier has not reported this invoice in GSTR-2B."))
    for p in open_portal:
        findings.append(Finding(MISSING_IN_BOOKS, None, p, Decimal(0), Decimal(0),
                                f"GSTR-2B shows {_rs(p.tax)} credit for an invoice not in the books."))
    return findings


def summarize(findings: list[Finding]) -> Summary:
    counts = {c: 0 for c in (MATCHED, AMOUNT_MISMATCH, MISSING_IN_2B, MISSING_IN_BOOKS, WRONG_GSTIN)}
    for f in findings:
        counts[f.classification] += 1
    return Summary(
        counts=counts,
        itc_in_books=sum((f.book.tax for f in findings if f.book), Decimal(0)),
        itc_claimable=sum((f.itc_claimable for f in findings), Decimal(0)),
        itc_deferred=sum((f.itc_deferred for f in findings), Decimal(0)),
        itc_at_risk=sum((f.itc_at_risk for f in findings), Decimal(0)))
