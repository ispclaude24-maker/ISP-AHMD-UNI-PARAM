"""Runs the three sample cases against the real Claude API and checks the agreed ratings.

Costs money, so it is skipped unless DETECTIVE_LIVE=1 is set.
"""

import os

import pytest

from agent.detective.cli import investigate

pytestmark = pytest.mark.skipif(os.environ.get("DETECTIVE_LIVE") != "1",
                                reason="set DETECTIVE_LIVE=1 to call the real API")


def test_quarter_end_returns_is_high(cases):
    result = investigate(cases / "quarter_end_returns")
    assert result.rating.level == "High"
    by_id = {h.id: h for h in result.analysis.hypotheses}
    assert by_id["sales_booked_early"].verdict == "supported"


def test_clean_is_low(cases):
    assert investigate(cases / "clean").rating.level == "Low"


def test_industry_shift_is_never_high(cases):
    assert investigate(cases / "industry_shift").rating.level in ("Low", "Watch")
