import json
from pathlib import Path
from types import SimpleNamespace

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
