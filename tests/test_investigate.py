import pytest

from conftest import FakeClient, hyp, quarter_end_answer
from agent.detective.analysis import AnalysisError
from agent.detective.cli import investigate


def test_quarter_end_case_gives_agreed_result(cases):
    client = FakeClient(quarter_end_answer())
    result = investigate(cases / "quarter_end_returns", client=client)

    assert result.rating.level == "High"
    supported = [h.id for h in result.analysis.hypotheses if h.verdict == "supported"]
    assert supported == ["sales_booked_early"]
    for heading in ["## 1. What looks odd", "## 2. Explanations tested", "## 3. Risk rating",
                    "## 4. Next checks", "## 5. Questions for the owner"]:
        assert heading in result.report
    assert "Owner claim" in result.report


def test_request_uses_default_model_schema_and_fallback(cases):
    client = FakeClient(quarter_end_answer())
    investigate(cases / "quarter_end_returns", client=client)
    req = client.requests[0]
    assert req["model"] == "claude-sonnet-5-5"
    assert req["output_config"]["format"]["type"] == "json_schema"
    assert req["fallbacks"] == "default"
    assert '<evidence id="E2"' in req["messages"][0]["content"]


def test_model_can_be_switched(cases):
    client = FakeClient(quarter_end_answer())
    investigate(cases / "quarter_end_returns", client=client, model="claude-opus-5-5")
    assert client.requests[0]["model"] == "claude-opus-5-5"


def test_clean_case_skips_claude(cases):
    class Exploding:
        @property
        def beta(self):
            raise AssertionError("Claude should not be called")

    result = investigate(cases / "clean", client=Exploding())
    assert result.rating.level == "Low"
    assert "Nothing looks odd" in result.report


def test_owner_claim_cannot_support(cases):
    answer = quarter_end_answer()
    answer["hypotheses"][3] = hyp("industry_shift", "supported", ["E1"], severity="benign")
    answer["hypotheses"][1] = hyp("buyer_distress", "supported", ["E1"])
    result = investigate(cases / "quarter_end_returns", client=FakeClient(answer))
    by_id = {h.id: h for h in result.analysis.hypotheses}
    assert by_id["industry_shift"].verdict == "untested"
    assert by_id["buyer_distress"].verdict == "untested"
    assert "changed to untested" in result.report


def test_known_pattern_severity_cannot_be_changed(cases):
    answer = quarter_end_answer()
    answer["hypotheses"][0] = hyp("sales_booked_early", "supported", ["E2"], severity="benign")
    result = investigate(cases / "quarter_end_returns", client=FakeClient(answer))
    assert result.rating.level == "High"


def test_added_hypothesis_is_kept(cases):
    answer = quarter_end_answer()
    answer["hypotheses"].append(hyp("related_party_sales", "untested", severity="serious",
                                    name="Sales to related parties"))
    result = investigate(cases / "quarter_end_returns", client=FakeClient(answer))
    assert "Sales to related parties (added for this case)" in result.report


@pytest.mark.parametrize("change, message", [
    (lambda a: a["hypotheses"][0].update(evidence_ids=["E9"]), "does not exist"),
    (lambda a: a["hypotheses"].pop(), "skips known patterns"),
    (lambda a: a["evidence_origins"].pop(), "does not classify"),
])
def test_bad_answers_are_rejected(cases, change, message):
    answer = quarter_end_answer()
    change(answer)
    with pytest.raises(AnalysisError, match=message):
        investigate(cases / "quarter_end_returns", client=FakeClient(answer))


def test_refusal_is_reported(cases):
    client = FakeClient(quarter_end_answer(), stop_reason="refusal")
    with pytest.raises(AnalysisError, match="declined"):
        investigate(cases / "quarter_end_returns", client=client)
