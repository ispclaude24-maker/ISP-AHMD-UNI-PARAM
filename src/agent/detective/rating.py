"""Known patterns, verdicts, and the fixed rating rules (see docs/adr/0001)."""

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
    KnownPattern("buyer_distress", "Buyer distress",
                 "Buyers are in financial trouble and paying late or not at all.", SERIOUS),
    KnownPattern("sales_booked_early", "Sales booked early",
                 "Sales were booked before period end to flatter the numbers, then reversed "
                 "through returns or credit notes.", SERIOUS),
    KnownPattern("fake_sales", "Fake sales",
                 "Some recorded sales never happened, so the money owed will never arrive.", SERIOUS),
    KnownPattern("industry_shift", "Industry-wide change",
                 "The whole sector now pays more slowly, not just this borrower's buyers.", BENIGN),
    KnownPattern("easier_terms", "Easier payment terms",
                 "The borrower deliberately gave buyers longer to pay in order to win sales.", WATCH),
    KnownPattern("weak_collection", "Weak collection",
                 "The borrower is chasing overdue payments less hard than before.", WATCH),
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


def rate(hypotheses: list[Hypothesis]) -> Rating:
    def names(severity: str, verdict: str) -> list[str]:
        return [h.name for h in hypotheses if h.severity == severity and h.verdict == verdict]

    if serious_supported := names(SERIOUS, SUPPORTED):
        return Rating("High", "Serious explanation supported by independent evidence: "
                      + ", ".join(serious_supported) + ".")
    serious_untested = names(SERIOUS, UNTESTED)
    watch_supported = names(WATCH, SUPPORTED)
    if serious_untested or watch_supported:
        parts = []
        if serious_untested:
            parts.append("serious explanations not yet ruled out: " + ", ".join(serious_untested))
        if watch_supported:
            parts.append("explanations worth watching are supported: " + ", ".join(watch_supported))
        text = "; ".join(parts)
        return Rating("Watch", text[0].upper() + text[1:] + ".")
    return Rating("Low", "Every serious explanation is contradicted by independent evidence.")


NO_RED_FLAGS = Rating("Low", "No red flags in the figures.")
