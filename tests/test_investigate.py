import pytest

from agent.analysis import AnalysisError
from agent.cli import investigate, main

from conftest import BORROWERS, FakeClient, fake_invoices_answer, hyp, origin

FAKE = BORROWERS / "fake_invoices"


def test_fake_invoices_gives_agreed_result():
    result = investigate(FAKE, client=FakeClient(fake_invoices_answer()))
    assert result.rating.level == "High"
    supported = [h.id for h in result.analysis.hypotheses if h.verdict == "supported"]
    assert supported == ["fake_invoices"]
    for heading in ["## 1. What looks odd", "## 2. Explanations tested", "## 3. Risk rating",
                    "## 4. Next checks", "## 5. Questions to ask"]:
        assert heading in result.report


def test_match_results_are_added_as_evidence():
    result = investigate(FAKE, client=FakeClient(fake_invoices_answer()))
    ids = [e.id for e in result.evidence]
    assert ids == ["E1", "E2", "E3", "E4", "E5", "M1", "M2", "M3", "M4"]
    assert "Shree Ganesh Traders" in result.evidence[7].finding


def test_questions_are_grouped_borrower_first():
    result = investigate(FAKE, client=FakeClient(fake_invoices_answer()))
    assert list(result.analysis.questions) == ["Borrower", "Om Sai Enterprises"]
    assert result.report.index("**Borrower**") < result.report.index("**Om Sai Enterprises**")


def test_request_uses_default_model_schema_fallback_and_evidence():
    client = FakeClient(fake_invoices_answer())
    investigate(FAKE, client=client)
    req = client.requests[0]
    assert req["model"] == "claude-sonnet-5-5"
    assert req["output_config"]["format"]["type"] == "json_schema"
    assert req["fallbacks"] == "default"
    assert '<evidence id="M2"' in req["messages"][0]["content"]


def test_model_can_be_switched():
    client = FakeClient(fake_invoices_answer())
    investigate(FAKE, client=client, model="claude-opus-5-5")
    assert client.requests[0]["model"] == "claude-opus-5-5"


def test_clean_case_is_low_without_calling_claude():
    class Exploding:
        @property
        def beta(self):
            raise AssertionError("Claude should not be called")

    result = investigate(BORROWERS / "clean", client=Exploding())
    assert result.rating.level == "Low"
    assert "Nothing looks odd" in result.report


def test_statements_cannot_support():
    answer = fake_invoices_answer()
    answer["hypotheses"][1] = hyp("timing_gap", "supported", ["E1", "E5"], severity="benign")
    answer["hypotheses"][4] = hyp("ineligible_credit", "supported", ["E1"])
    result = investigate(FAKE, client=FakeClient(answer))
    by_id = {h.id: h for h in result.analysis.hypotheses}
    assert by_id["timing_gap"].verdict == "untested"
    assert by_id["ineligible_credit"].verdict == "untested"
    assert "changed to untested" in result.report


def test_match_results_are_always_independent():
    answer = fake_invoices_answer()
    answer["evidence_origins"][5] = origin("M1", "statement")
    result = investigate(FAKE, client=FakeClient(answer))
    assert result.analysis.origins["M1"][0] == "independent"


def test_known_pattern_severity_cannot_be_changed():
    answer = fake_invoices_answer()
    answer["hypotheses"][0] = hyp("fake_invoices", "supported", ["E2"], severity="benign")
    assert investigate(FAKE, client=FakeClient(answer)).rating.level == "High"


def test_added_hypothesis_is_kept():
    answer = fake_invoices_answer()
    answer["hypotheses"].append(hyp("related_party_purchases", severity="serious",
                                    name="Purchases from related parties"))
    result = investigate(FAKE, client=FakeClient(answer))
    assert "Purchases from related parties (added for this case)" in result.report


@pytest.mark.parametrize("change, message", [
    (lambda a: a["hypotheses"][0].update(evidence_ids=["E9"]), "does not exist"),
    (lambda a: a["hypotheses"].pop(), "skips known patterns"),
    (lambda a: a["evidence_origins"].pop(), "does not classify"),
])
def test_bad_answers_are_rejected(change, message):
    answer = fake_invoices_answer()
    change(answer)
    with pytest.raises(AnalysisError, match=message):
        investigate(FAKE, client=FakeClient(answer))


def test_refusal_is_reported():
    with pytest.raises(AnalysisError, match="declined"):
        investigate(FAKE, client=FakeClient(fake_invoices_answer(), stop_reason="refusal"))


def test_register_without_2b_is_refused(tmp_path):
    for name in ("figures.csv", "evidence.csv", "purchase_register.csv"):
        (tmp_path / name).write_bytes((FAKE / name).read_bytes())
    with pytest.raises(ValueError, match="or neither"):
        investigate(tmp_path, client=FakeClient(fake_invoices_answer()))


def test_cli_writes_report_for_clean_case(tmp_path, capsys):
    out = tmp_path / "r.md"
    assert main([str(BORROWERS / "clean"), "--out", str(out)]) == 0
    assert "Risk rating: Low" in capsys.readouterr().out
    assert out.read_text(encoding="utf-8").startswith("# LedgerLens report: clean")
