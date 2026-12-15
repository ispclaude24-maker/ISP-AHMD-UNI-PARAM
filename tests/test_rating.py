from agent.detective.rating import Hypothesis, rate


def h(severity, verdict, name="x"):
    return Hypothesis(id=name, name=name, severity=severity, known=True, expectations=[],
                      verdict=verdict, evidence_ids=[], reasoning="")


def test_serious_supported_is_high():
    assert rate([h("serious", "supported"), h("serious", "contradicted")]).level == "High"


def test_serious_untested_is_watch():
    assert rate([h("serious", "untested"), h("serious", "contradicted")]).level == "Watch"


def test_watch_supported_is_watch():
    assert rate([h("serious", "contradicted"), h("watch", "supported")]).level == "Watch"


def test_all_serious_contradicted_is_low():
    hyps = [h("serious", "contradicted"), h("watch", "untested"), h("benign", "supported")]
    assert rate(hyps).level == "Low"


def test_watch_reason_keeps_names():
    r = rate([h("serious", "untested", name="Buyer distress")])
    assert "Buyer distress" in r.reason and r.reason[0].isupper()
