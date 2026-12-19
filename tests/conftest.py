import json
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent.parent
ITC_CASES = ROOT / "data" / "sample" / "itc"
BORROWERS = ROOT / "data" / "sample" / "borrowers"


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


def origin(id, kind):
    return {"id": id, "origin": kind, "why": f"why {id} is {kind}"}


def fake_invoices_answer() -> dict:
    """The answer agreed as correct for the fake_invoices case (E1-E5 plus match results M1-M4)."""
    return {
        "evidence_origins": [origin("E1", "statement"), origin("E2", "independent"),
                             origin("E3", "independent"), origin("E4", "independent"),
                             origin("E5", "statement"),
                             *(origin(f"M{i}", "independent") for i in range(1, 5))],
        "hypotheses": [
            hyp("fake_invoices", "supported", ["E2", "E3", "E4", "M3", "M4"]),
            hyp("timing_gap", "contradicted", ["E2", "M2"], severity="benign"),
            hyp("clerical_error", "contradicted", ["M2"], severity="watch"),
            hyp("supplier_not_filing", "untested", ["E5"], severity="watch"),
            hyp("ineligible_credit"),
            hyp("circular_trading"),
        ],
        "next_checks": [{"check": "Ask for transport documents for every invoice from the two cancelled suppliers.",
                         "settles": ["fake_invoices"], "why": "Real goods leave a trail."}],
        "questions": [
            {"ask": "Om Sai Enterprises", "question": "Which GSTIN did you file the March invoices under?"},
            {"ask": "borrower", "question": "How were Shree Ganesh Traders and Om Sai Enterprises paid?"},
        ],
    }


def make_invoice_image(path, lines):
    """Draw a typed GST invoice as a plain image, for OCR tests."""
    from PIL import Image, ImageDraw, ImageFont
    try:
        font = ImageFont.truetype("arial.ttf", 30)
    except OSError:
        font = ImageFont.load_default(size=30)
    img = Image.new("RGB", (1300, 60 + 55 * len(lines)), "white")
    d = ImageDraw.Draw(img)
    for i, text in enumerate(lines):
        d.text((40, 30 + 55 * i), text, fill="black", font=font)
    img.save(path)
