"""Known patterns, verdicts, and the fixed rating rules (see docs/adr/0004)."""

from dataclasses import dataclass, field

SERIOUS, WATCH, BENIGN = "serious", "watch", "benign"
SUPPORTED, CONTRADICTED, UNTESTED = "supported", "contradicted", "untested"
SEVERITIES = (SERIOUS, WATCH, BENIGN)
VERDICTS = (SUPPORTED, CONTRADICTED, UNTESTED)


@dataclass(frozen=True)
class KnownPattern:
    id: str
    name: str
    description: str
    severity: str


KNOWN_PATTERNS = (
    KnownPattern("timing_gap", "Timing gap",
                 "Suppliers filed late, so the credit will appear in a later month's GSTR-2B.", BENIGN),
    KnownPattern("clerical_error", "Clerical error",
                 "A typing or classification mistake in GSTR-3B, or a wrong supplier GSTIN in the books.", WATCH),
    KnownPattern("supplier_not_filing", "Supplier not filing",
                 "The borrower paid real suppliers who are not filing their returns or paying their GST, "
                 "so the credit may have to be reversed.", WATCH),
    KnownPattern("ineligible_credit", "Blocked or ineligible credit",
                 "Credit taken on items the law blocks (section 17(5)), or not reversed after 180 days "
                 "without paying the supplier.", SERIOUS),
    KnownPattern("fake_invoices", "Fake invoices",
                 "Credit taken on invoices with no real goods or services behind them, often from shell "
                 "or cancelled suppliers.", SERIOUS),
    KnownPattern("circular_trading", "Circular trading",
                 "Purchases and sales inflated by passing invoices around related businesses.", SERIOUS),
)
KNOWN_BY_ID = {p.id: p for p in KNOWN_PATTERNS}


@dataclass
class Hypothesis:
    id: str
    name: str
    severity: str
    known: bool
    expectations: list[str]
    verdict: str
    evidence_ids: list[str]
    reasoning: str
    notes: list[str] = field(default_factory=list)  # changes the code made to the model's verdict


@dataclass(frozen=True)
class Rating:
    level: str  # Low, Watch or High
    reason: str


NO_RED_FLAGS = Rating("Low", "No red flags in the GST figures.")


def rate(hypotheses: list[Hypothesis]) -> Rating:
    def names(severity: str, verdict: str) -> list[str]:
        return [h.name for h in hypotheses if h.severity == severity and h.verdict == verdict]

    if serious_supported := names(SERIOUS, SUPPORTED):
        return Rating("High", "Serious explanation supported by independent evidence: "
                      + ", ".join(serious_supported) + ".")
    parts = []
    if serious_untested := names(SERIOUS, UNTESTED):
        parts.append("serious explanations not yet ruled out: " + ", ".join(serious_untested))
    if watch_supported := names(WATCH, SUPPORTED):
        parts.append("explanations worth watching are supported: " + ", ".join(watch_supported))
    if parts:
        text = "; ".join(parts)
        return Rating("Watch", text[0].upper() + text[1:] + ".")
    return Rating("Low", "Every serious explanation is contradicted by independent evidence.")
