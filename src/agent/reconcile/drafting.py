"""Claude explains each supplier's mismatches, ranks who to chase first and drafts the email.

It is given the findings as facts; it never classifies an invoice or changes an amount
(docs/adr/0002). Its output is checked before anyone sees it.
"""

import json
from dataclasses import dataclass, field

from matching import AMOUNT_MISMATCH, MISSING_IN_2B, WRONG_GSTIN, Finding

DEFAULT_MODEL = "claude-sonnet-5-5"

# Findings that need a message to the supplier. Missing in books is an internal check instead.
EMAIL_CLASSES = (AMOUNT_MISMATCH, MISSING_IN_2B, WRONG_GSTIN)
PRIORITIES = ("high", "medium", "low")

SYSTEM_PROMPT = """You help the accounts team of an Indian MSME follow up with suppliers after matching
their purchase register against GSTR-2B.

You receive, per supplier, the invoices that did not match and exactly why. For each supplier:
- priority: high if a large amount of input tax credit is at risk or the issue is likely to repeat, else medium or low.
- explanation: two sentences for the accountant on what went wrong and what is at stake.
- subject and body: a short, polite, specific email to the supplier asking them to fix or confirm. Mention every
  invoice number listed for that supplier, with the amounts given. Ask them to correct it in their GSTR-1 where relevant.
  Sign off as "Accounts team".

Rules: use only the numbers provided; never invent invoices, dates or amounts; never promise payment dates or
threaten action; never state that the supplier is at fault, since it may be an error in our books.
Return one entry for every supplier provided, identified by its gstin."""

OUTPUT_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["drafts"],
    "properties": {"drafts": {"type": "array", "items": {
        "type": "object",
        "additionalProperties": False,
        "required": ["gstin", "priority", "explanation", "subject", "body"],
        "properties": {
            "gstin": {"type": "string"},
            "priority": {"type": "string", "enum": list(PRIORITIES)},
            "explanation": {"type": "string"},
            "subject": {"type": "string"},
            "body": {"type": "string"},
        }}}},
}


class DraftError(Exception):
    pass


@dataclass
class Draft:
    gstin: str
    supplier: str
    priority: str
    explanation: str
    subject: str
    body: str
    invoices: list[str] = field(default_factory=list)
    decision: str = "pending"  # pending | approved | rejected


def group_by_supplier(findings: list[Finding]) -> dict[str, list[Finding]]:
    """Findings that need a supplier email, keyed by the supplier GSTIN in our books."""
    groups: dict[str, list[Finding]] = {}
    for f in findings:
        if f.classification in EMAIL_CLASSES and f.book:
            groups.setdefault(f.book.gstin, []).append(f)
    return groups


def build_user_message(groups: dict[str, list[Finding]], company: str) -> str:
    payload = []
    for gstin, fs in groups.items():
        payload.append({
            "gstin": gstin,
            "supplier": fs[0].book.supplier_name,
            "invoices": [{
                "invoice_no": f.book.number, "date": f.book.date.isoformat(),
                "classification": f.classification, "reason": f.reason,
                "tax_in_our_books": str(f.book.tax),
                "tax_in_gstr2b": str(f.portal.tax) if f.portal else None,
                "itc_at_risk": str(f.itc_at_risk),
            } for f in fs]})
    return f"Our company: {company}\n\nSuppliers to write to:\n{json.dumps(payload, indent=2)}"


def call_claude(client, user_message: str, model: str = DEFAULT_MODEL) -> dict:
    response = client.beta.messages.create(
        model=model,
        max_tokens=16000,
        system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": user_message}],
        output_config={"format": {"type": "json_schema", "schema": OUTPUT_SCHEMA}},
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )
    if response.stop_reason == "refusal":
        raise DraftError("Claude declined to draft these emails.")
    if response.stop_reason == "max_tokens":
        raise DraftError("Claude's answer was cut off before it finished.")
    text = next((b.text for b in response.content if b.type == "text"), None)
    if text is None:
        raise DraftError("Claude returned no answer text.")
    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        raise DraftError(f"Claude's answer was not valid JSON: {e}") from e


def check(raw: dict, groups: dict[str, list[Finding]]) -> list[Draft]:
    """Reject drafts that skip a supplier, invent one, or leave out an invoice."""
    drafts = {}
    for d in raw["drafts"]:
        if d["gstin"] not in groups:
            raise DraftError(f"Claude drafted an email for an unknown supplier {d['gstin']}.")
        invoices = [f.book.number for f in groups[d["gstin"]]]
        missing = [n for n in invoices if n not in d["body"]]
        if missing:
            raise DraftError(f"The draft for {d['gstin']} leaves out invoice(s) {', '.join(missing)}.")
        drafts[d["gstin"]] = Draft(d["gstin"], groups[d["gstin"]][0].book.supplier_name, d["priority"],
                                   d["explanation"], d["subject"], d["body"], invoices)
    absent = set(groups) - set(drafts)
    if absent:
        raise DraftError(f"Claude wrote no email for: {', '.join(sorted(absent))}.")
    return sorted(drafts.values(), key=lambda d: PRIORITIES.index(d.priority))
