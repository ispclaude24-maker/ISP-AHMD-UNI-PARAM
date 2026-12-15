"""The one-page ITC summary. It exports only once every supplier draft has been decided."""

from matching import MISSING_IN_BOOKS, Finding, Summary

from .drafting import Draft


class PendingApproval(Exception):
    pass


def _rs(x) -> str:
    return f"Rs {x:,.2f}"


def render(period: str, findings: list[Finding], summary: Summary, drafts: list[Draft]) -> str:
    pending = [d.supplier for d in drafts if d.decision == "pending"]
    if pending:
        raise PendingApproval(f"Approve or reject the draft for: {', '.join(pending)}.")
    out = [f"# ITC reconciliation summary: {period}", ""]
    out += [f"- ITC in purchase register: {_rs(summary.itc_in_books)}",
            f"- **Claim this month: {_rs(summary.itc_claimable)}**",
            f"- Defer: {_rs(summary.itc_deferred)}",
            f"- ITC at risk (booked but not supported by GSTR-2B): {_rs(summary.itc_at_risk)}", ""]
    out += ["## Invoices by result", ""]
    out += [f"- {name}: {n}" for name, n in summary.counts.items()]
    out += ["", "## Claim or defer, invoice by invoice", "",
            "| Supplier | Invoice | Result | Claim | Defer | Why |", "|---|---|---|---|---|---|"]
    for f in findings:
        inv = f.book or f.portal
        out.append(f"| {inv.supplier_name} | {inv.number} | {f.classification} | {_rs(f.itc_claimable)} "
                   f"| {_rs(f.itc_deferred)} | {f.reason} |")
    missing = [f for f in findings if f.classification == MISSING_IN_BOOKS]
    if missing:
        out += ["", "## Check internally", "",
                "These invoices are in GSTR-2B but not in the books. Find the bill and record it before claiming."]
        out += [f"- {f.portal.supplier_name} {f.portal.number}: {_rs(f.portal.tax)}" for f in missing]
    out += ["", "## Supplier emails", ""]
    if not drafts:
        out.append("None needed.")
    for d in drafts:
        if d.decision == "approved":
            out += [f"### {d.supplier} ({d.priority} priority): approved", "", f"**Subject:** {d.subject}", "", d.body, ""]
        else:
            out += [f"### {d.supplier} ({d.priority} priority): rejected, not sent", ""]
    out += ["", "_Academic prototype, not tax advice. A person approved every item above._"]
    return "\n".join(out) + "\n"
