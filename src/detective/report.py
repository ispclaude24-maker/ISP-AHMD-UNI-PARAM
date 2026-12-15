"""Writes the Markdown report the analyst reads before calling the owner."""

from .analysis import Analysis
from .data import EvidenceItem
from .figures import Metrics
from .rating import SERIOUS, WATCH, Rating

_SEVERITY_ORDER = {SERIOUS: 0, WATCH: 1}
_VERDICT_LABEL = {"supported": "**Supported**", "contradicted": "Contradicted",
                  "untested": "Not yet tested"}


def _cell(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", " ")


def render(case: str, m: Metrics, flags: list[str], evidence: list[EvidenceItem],
           rating: Rating, analysis: Analysis | None) -> str:
    out = [f"# Borrower Detective report: {case}", ""]

    out += ["## 1. What looks odd", "",
            f"| | {m.earlier.label} | {m.later.label} | Change |", "|---|---|---|---|",
            f"| Sales | {m.earlier.sales:g} | {m.later.sales:g} | {m.sales_growth_pct:+.1f}% |",
            f"| Owed by buyers | {m.earlier.owed_by_buyers:g} | {m.later.owed_by_buyers:g} "
            f"| {m.owed_growth_pct:+.1f}% |",
            f"| Days to collect | {m.days_to_collect_earlier:.1f} | {m.days_to_collect_later:.1f} "
            f"| {m.days_to_collect_change:+.1f} days |", ""]
    out += [f"- {f}" for f in flags] if flags else ["Nothing looks odd in the figures."]
    out.append("")

    out += ["## 2. Explanations tested", ""]
    if analysis:
        out += ["| Explanation | Severity | Verdict | Evidence | Reasoning |",
                "|---|---|---|---|---|"]
        for h in sorted(analysis.hypotheses, key=lambda h: _SEVERITY_ORDER.get(h.severity, 2)):
            name = h.name if h.known else f"{h.name} (added for this case)"
            reasoning = " ".join([h.reasoning, *(f"_{n}_" for n in h.notes)])
            out.append(f"| {_cell(name)} | {h.severity} | {_VERDICT_LABEL[h.verdict]} "
                       f"| {', '.join(h.evidence_ids) or '-'} | {_cell(reasoning)} |")
        out += ["", "**What each explanation predicts**", ""]
        for h in analysis.hypotheses:
            out.append(f"- **{h.name}**: " + "; ".join(h.expectations))
        out.append("")
    else:
        out += ["Not run, because nothing looks odd.", ""]

    out += ["**Evidence**", "", "| ID | Source | Origin | Finding |", "|---|---|---|---|"]
    for e in evidence:
        origin = "-"
        if analysis:
            kind, why = analysis.origins[e.id]
            origin = f"{'Owner claim' if kind == 'owner' else 'Independent'}: {why}"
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

    out += ["## 5. Questions for the owner", ""]
    if analysis and analysis.owner_questions:
        out += [f"{i}. {q}" for i, q in enumerate(analysis.owner_questions, 1)]
    else:
        out.append("None.")
    out.append("")
    return "\n".join(out)
