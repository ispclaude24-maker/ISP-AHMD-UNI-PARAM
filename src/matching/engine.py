"""Deterministic matching of the purchase register against GSTR-2B.

Same inputs always give the same match results, so they can serve as independent evidence
about a borrower (see docs/adr/0003). Three passes, each over what the previous passes left unmatched:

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
class MatchResult:
    classification: str
    book: Invoice | None
    portal: Invoice | None      # the GSTR-2B side
    itc_at_risk: Decimal        # credit in the books that GSTR-2B does not back
    reason: str


@dataclass(frozen=True)
class Summary:
    counts: dict[str, int]
    itc_in_books: Decimal
    itc_at_risk: Decimal


def normalize_number(number: str) -> str:
    """'0045/26' and '45/26' are the same invoice: drop leading zeros, case and punctuation."""
    s = re.sub(r"(?<!\d)0+(?=\d)", "", number.upper())
    return re.sub(r"[^A-Z0-9]", "", s)


def _fold(s: str) -> str:
    """Letters and digits OCR confuses, folded together (see _number_score)."""
    return s.translate(str.maketrans("OQDILSBZ", "00011582"))


def _number_score(a: str, b: str) -> float:
    """Similarity of two normalised invoice numbers. Numbers equal once OCR's look-alike letters and
    digits are folded together are almost certainly the same invoice read twice."""
    return max(fuzz.ratio(a, b), fuzz.ratio(_fold(a), _fold(b)))


def _rs(x: Decimal) -> str:
    return f"Rs {x:,.2f}"


def _pair(book: Invoice, portal: Invoice, note: str = "") -> MatchResult:
    diff = book.tax - portal.tax
    if abs(diff) <= TOLERANCE:
        return MatchResult(MATCHED, book, portal, Decimal(0), note or "Books and GSTR-2B agree.")
    reason = f"Books show {_rs(book.tax)} tax, GSTR-2B shows {_rs(portal.tax)}."
    return MatchResult(AMOUNT_MISMATCH, book, portal, max(Decimal(0), diff), (note + " " + reason).strip())


def reconcile(books: list[Invoice], portal: list[Invoice]) -> list[MatchResult]:
    results: list[MatchResult] = []
    open_books = list(books)
    open_portal = list(portal)

    # Pass 1: exact GSTIN + normalised number.
    still_open = []
    for b in open_books:
        key = (b.gstin, normalize_number(b.number))
        hit = next((p for p in open_portal if (p.gstin, normalize_number(p.number)) == key), None)
        if hit:
            open_portal.remove(hit)
            results.append(_pair(b, hit))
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
            score = _number_score(normalize_number(b.number), normalize_number(p.number))
            if score > best_score:
                best, best_score = p, score
        if best and best_score >= NUMBER_SIMILARITY:
            open_portal.remove(best)
            results.append(_pair(b, best, f"Invoice number differs: books {b.number!r}, GSTR-2B {best.number!r}."))
        else:
            still_open.append(b)
    open_books = still_open

    # Pass 3: books carry a mistyped supplier GSTIN.
    still_open = []
    for b in open_books:
        hit = next((p for p in open_portal
                    if p.gstin != b.gstin
                    and fuzz.ratio(p.gstin, b.gstin) >= GSTIN_SIMILARITY
                    and _number_score(normalize_number(b.number), normalize_number(p.number)) >= NUMBER_SIMILARITY
                    and abs(p.tax - b.tax) <= TOLERANCE), None)
        if hit:
            open_portal.remove(hit)
            results.append(MatchResult(
                WRONG_GSTIN, b, hit, b.tax,
                f"Books record GSTIN {b.gstin}, but GSTR-2B has this invoice under {hit.gstin}."))
        else:
            still_open.append(b)

    for b in still_open:
        results.append(MatchResult(MISSING_IN_2B, b, None, b.tax,
                                "The supplier has not reported this invoice in GSTR-2B."))
    for p in open_portal:
        results.append(MatchResult(MISSING_IN_BOOKS, None, p, Decimal(0),
                                f"GSTR-2B shows {_rs(p.tax)} credit for an invoice not in the books."))
    return results


def summarize(results: list[MatchResult]) -> Summary:
    counts = {c: 0 for c in (MATCHED, AMOUNT_MISMATCH, MISSING_IN_2B, MISSING_IN_BOOKS, WRONG_GSTIN)}
    for f in results:
        counts[f.classification] += 1
    return Summary(
        counts=counts,
        itc_in_books=sum((f.book.tax for f in results if f.book), Decimal(0)),
        itc_at_risk=sum((f.itc_at_risk for f in results), Decimal(0)))
