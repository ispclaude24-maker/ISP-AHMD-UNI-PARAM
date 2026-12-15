import json
from pathlib import Path
from types import SimpleNamespace

import pytest

CASES = Path(__file__).resolve().parent.parent / "data" / "sample" / "detective"
ITC_CASES = Path(__file__).resolve().parent.parent / "data" / "sample" / "itc"


class FakeClient:
    """Stands in for anthropic.Anthropic(): returns a canned answer and records the request."""

    def __init__(self, answer: dict, stop_reason: str = "end_turn"):
        self.requests = []
        text = SimpleNamespace(type="text", text=json.dumps(answer))
        response = SimpleNamespace(stop_reason=stop_reason, content=[text])

        def create(**kwargs):
            self.requests.append(kwargs)
            return response

        self.beta = SimpleNamespace(messages=SimpleNamespace(create=create))


def hyp(id, verdict="untested", evidence_ids=(), severity="serious", name=None):
    return {"id": id, "name": name or id, "severity": severity,
            "expectations": [f"expectation for {id}"], "verdict": verdict,
            "evidence_ids": list(evidence_ids), "reasoning": f"reasoning for {id}"}


def quarter_end_answer(**overrides) -> dict:
    """The answer agreed as correct for the quarter_end_returns case."""
    answer = {
        "evidence_origins": [
            {"id": "E1", "origin": "owner", "why": "Manager's note repeats the owner's account."},
            {"id": "E2", "origin": "independent", "why": "GST e-invoices are filed with the tax portal."},
        ],
        "hypotheses": [
            hyp("sales_booked_early", "supported", ["E2"]),
            hyp("buyer_distress", "untested", ["E1"]),
            hyp("fake_sales"),
            hyp("industry_shift", severity="benign"),
            hyp("easier_terms", severity="watch"),
            hyp("weak_collection", severity="watch"),
        ],
        "next_checks": [{"check": "Compare distributor credit notes against e-invoices.",
                         "settles": ["sales_booked_early"], "why": "Shows whether the returns reverse the spike."}],
        "owner_questions": ["Why did the distributors return goods two weeks after quarter-end?"],
    }
    answer.update(overrides)
    return answer


@pytest.fixture
def cases():
    return CASES
