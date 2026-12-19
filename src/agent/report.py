"""Writes the Markdown report the analyst reads before the call."""

from .analysis import STATEMENT, Analysis
from .data import EvidenceItem, Month
from .figures import total_gap_pct, view
from .rating import SERIOUS, WATCH, Rating

_SEVERITY_ORDER = {SERIOUS: 0, WATCH: 1}
_VERDICT_LABEL = {"supported": "**Supported**", "contradicted": "Contradicted",
                  "untested": "Not yet tested"}


def _cell(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", " ")


def _pct(x: float) -> str:
    return "n/a" if x == float("inf") else f"{x:.0f}%"


def render(case: str, months: list[Month], flags: list[str], evidence: list[EvidenceItem],
           rating: Rating, analysis: Analysis | None, scan_notes: list[str] | None = None) -> str:
    out = [f"# LedgerLens report: {case}", ""]

    out += ["## 1. What looks odd", "",
            "| Month | ITC claimed (3B) | ITC in 2B | Gap | Gap % | Credit / output tax |",
            "|---|---|---|---|---|---|"]
    for v in view(months):
        out.append(f"| {v.month.label} | {v.month.itc_claimed:,.0f} | {v.month.itc_available:,.0f} "
                   f"| {v.gap:,.0f} | {_pct(v.gap_pct)} | {_pct(v.coverage_pct)} |")
    out += ["", f"Gap across the period: {_pct(total_gap_pct(months))}.", ""]
    out += [f"- {f}" for f in flags] if flags else ["Nothing looks odd in the GST figures."]
    out.append("")

    out += ["## 2. Explanations tested", ""]
    if analysis:
        out += ["| Explanation | Severity | Verdict | Evidence | Reasoning |", "|---|---|---|---|---|"]
        for h in sorted(analysis.hypotheses, key=lambda h: _SEVERITY_ORDER.get(h.severity, 2)):
            name = h.name if h.known else f"{h.name} (added for this case)"
            reasoning = " ".join([h.reasoning, *(f"_{n}_" for n in h.notes)])
            out.append(f"| {_cell(name)} | {h.severity} | {_VERDICT_LABEL[h.verdict]} "
                       f"| {', '.join(h.evidence_ids) or '-'} | {_cell(reasoning)} |")
        out += ["", "**What each explanation predicts**", ""]
        out += [f"- **{h.name}**: " + "; ".join(h.expectations) for h in analysis.hypotheses]
        out.append("")
    else:
        out += ["Not run, because nothing looks odd.", ""]

    out += ["**Evidence**", "", "| ID | Source | Origin | Finding |", "|---|---|---|---|"]
    for e in evidence:
        origin = "-"
        if analysis:
            kind, why = analysis.origins[e.id]
            origin = f"{'Statement' if kind == STATEMENT else 'Independent'}: {why}"
        out.append(f"| {e.id} | {_cell(e.source)} | {_cell(origin)} | {_cell(e.finding)} |")
    out.append("")

    out += ["## 3. Risk rating", "", f"**{rating.level}**: {rating.reason}", ""]

    out += ["## 4. Next checks", ""]
    if analysis and analysis.next_checks:
        out += [f"{i}. {c.check} _Settles: {', '.join(c.settles)}._ {c.why}"
                for i, c in enumerate(analysis.next_checks, 1)]
    else:
        out.append("None.")
    out.append("")

    out += ["## 5. Questions to ask", ""]
    if analysis and analysis.questions:
        for who, qs in analysis.questions.items():
            out += [f"**{who}**", ""] + [f"{i}. {q}" for i, q in enumerate(qs, 1)] + [""]
    else:
        out += ["None.", ""]

    if scan_notes:
        out += ["## 6. Scanned invoices to check", "",
                "OCR can misread digits. Compare each of these with the paper before relying on the matching.", ""]
        out += [f"- {n}" for n in scan_notes] + [""]
    return "\n".join(out)
