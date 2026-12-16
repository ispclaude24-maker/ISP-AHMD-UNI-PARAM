"""The free mode: the question is pasted into claude.ai and the reply pasted back."""

import json

import pytest

from agent.analysis import AnalysisError, parse_answer_text
from agent.cli import finish, main, prepare

from conftest import BORROWERS, fake_invoices_answer

FAKE = BORROWERS / "fake_invoices"


def test_prepare_gives_a_self_contained_question():
    prepared = prepare(FAKE)
    assert prepared.result is None
    p = prepared.prompt
    assert "credit analyst" in p                       # the instructions
    assert '<evidence id="M3"' in p                    # evidence, including match results
    assert "fake_invoices (serious)" in p              # the known patterns
    assert '"evidence_origins"' in p and "Reply with one JSON object" in p  # the answer format


def test_prepare_for_clean_case_needs_no_question():
    prepared = prepare(BORROWERS / "clean")
    assert prepared.prompt is None
    assert prepared.result.rating.level == "Low"


def test_finish_with_a_typical_claude_ai_reply():
    reply = "Here is the analysis:\n```json\n" + json.dumps(fake_invoices_answer(), indent=2) + "\n```\nHope this helps."
    result = finish(FAKE, reply)
    assert result.rating.level == "High"
    assert [h.id for h in result.analysis.hypotheses if h.verdict == "supported"] == ["fake_invoices"]


def test_finish_still_enforces_the_statement_rule():
    answer = fake_invoices_answer()
    answer["hypotheses"][4]["verdict"] = "supported"
    answer["hypotheses"][4]["evidence_ids"] = ["E1"]   # ineligible_credit, on the borrower's word only
    result = finish(FAKE, json.dumps(answer))
    assert {h.id: h.verdict for h in result.analysis.hypotheses}["ineligible_credit"] == "untested"


@pytest.mark.parametrize("text, message", [
    ("Sorry, I can't help with that.", "no JSON object"),
    ('{"evidence_origins": [}', "not valid JSON"),
    ('{"hypotheses": []}', "missing 'evidence_origins'"),
])
def test_bad_replies_get_clear_messages(text, message):
    with pytest.raises(AnalysisError, match=message):
        parse_answer_text(text)


def test_wrong_verdict_word_is_named():
    answer = fake_invoices_answer()
    answer["hypotheses"][0]["verdict"] = "likely"
    with pytest.raises(AnalysisError, match="'likely', expected one of supported"):
        parse_answer_text(json.dumps(answer))


def test_empty_reply_is_refused():
    with pytest.raises(AnalysisError, match="empty"):
        finish(FAKE, "   ")


def test_cli_two_step_flow(tmp_path, capsys):
    out = tmp_path / "fake.md"
    assert main([str(FAKE), "--out", str(out)]) == 0
    prompt_file = tmp_path / "fake.prompt.txt"
    assert "Reply with one JSON object" in prompt_file.read_text(encoding="utf-8")
    assert "claude.ai" in capsys.readouterr().out
    assert not out.exists()

    reply = tmp_path / "reply.txt"
    reply.write_text(json.dumps(fake_invoices_answer()), encoding="utf-8")
    assert main([str(FAKE), "--answer", str(reply), "--out", str(out)]) == 0
    assert "Risk rating: High" in capsys.readouterr().out
    assert out.read_text(encoding="utf-8").startswith("# LedgerLens report: fake_invoices")
