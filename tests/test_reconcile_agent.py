import pytest

from agent.reconcile.cli import run
from agent.reconcile.drafting import DraftError
from agent.reconcile.report import PendingApproval, render

from conftest import ITC_CASES, FakeClient

REGISTER = ITC_CASES / "march_2026" / "purchase_register.csv"
GSTR2B = ITC_CASES / "march_2026" / "gstr2b.json"


def entry(gstin, invoice, priority="medium", body=None):
    return {"gstin": gstin, "priority": priority, "explanation": "Reason.", "subject": f"Re {invoice}",
            "body": body or f"Please check invoice {invoice}.\nAccounts team"}


def good_answer():
    return {"drafts": [entry("24BBBPB2222B1Z6", "BS-118"),
                       entry("24DDDPD4444D1Z8", "CHM-77", "high"),
                       entry("24EEEPE5555E1Z8", "LG-3301", "low")]}


def test_drafts_cover_each_supplier_and_are_ordered_by_priority():
    result = run(REGISTER, GSTR2B, client=FakeClient(good_answer()))
    assert [d.supplier for d in result.drafts] == ["Dev Chemicals", "Bharat Steel", "Eastern Logistics"]
    assert all(d.decision == "pending" for d in result.drafts)


def test_claude_is_given_the_facts_but_not_asked_for_amounts():
    client = FakeClient(good_answer())
    run(REGISTER, GSTR2B, company="Zed Traders", client=client)
    request = client.requests[0]
    text = request["messages"][0]["content"]
    assert "Zed Traders" in text and "BS-118" in text and "2880" in text
    assert "INV-001" not in text  # matched invoices need no email


def test_draft_that_omits_an_invoice_is_rejected():
    answer = good_answer()
    answer["drafts"][0]["body"] = "Please check your invoices."
    with pytest.raises(DraftError, match="BS-118"):
        run(REGISTER, GSTR2B, client=FakeClient(answer))


def test_draft_for_an_unknown_supplier_is_rejected():
    answer = good_answer()
    answer["drafts"].append(entry("24ZZZPZ0000Z1Z0", "X-1"))
    with pytest.raises(DraftError, match="unknown supplier"):
        run(REGISTER, GSTR2B, client=FakeClient(answer))


def test_missing_supplier_draft_is_rejected():
    answer = good_answer()
    answer["drafts"].pop()
    with pytest.raises(DraftError, match="no email"):
        run(REGISTER, GSTR2B, client=FakeClient(answer))


def test_refusal_is_reported():
    with pytest.raises(DraftError, match="declined"):
        run(REGISTER, GSTR2B, client=FakeClient(good_answer(), stop_reason="refusal"))


def test_nothing_to_chase_never_calls_claude(tmp_path):
    reg = tmp_path / "r.csv"
    reg.write_text("supplier_name,gstin,invoice_no,invoice_date,taxable_value,tax_amount\n"
                   "Alpha,24AAAPA1111A1Z5,INV-001,2026-03-02,100000,18000\n")
    g = tmp_path / "g.json"
    g.write_text('{"data":{"docdata":{"b2b":[{"ctin":"24AAAPA1111A1Z5","trdnm":"Alpha","inv":'
                 '[{"inum":"INV-001","dt":"02-03-2026","txval":100000,"cgst":9000,"sgst":9000}]}]}}}')
    client = FakeClient({"drafts": []})
    result = run(reg, g, client=client)
    assert client.requests == [] and result.drafts == []
    assert render("March", result.findings, result.summary, result.drafts)


def test_summary_is_blocked_until_every_draft_is_decided():
    result = run(REGISTER, GSTR2B, client=FakeClient(good_answer()))
    with pytest.raises(PendingApproval):
        render("March 2026", result.findings, result.summary, result.drafts)
    result.drafts[0].decision = "approved"
    result.drafts[1].decision = "rejected"
    result.drafts[2].decision = "approved"
    text = render("March 2026", result.findings, result.summary, result.drafts)
    assert "rejected, not sent" in text and "Claim this month" in text
    assert "FT-902" in text  # missing in books is listed for internal follow-up
