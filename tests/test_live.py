"""Runs the three sample borrowers against the real Claude API and checks the agreed ratings.

Costs money, so it is skipped unless LEDGERLENS_LIVE=1 is set.
"""

import os

import pytest

from agent.cli import investigate

from conftest import BORROWERS

pytestmark = pytest.mark.skipif(os.environ.get("LEDGERLENS_LIVE") != "1",
                                reason="set LEDGERLENS_LIVE=1 to call the real API")


def test_fake_invoices_is_high():
    result = investigate(BORROWERS / "fake_invoices")
    assert result.rating.level == "High"
    by_id = {h.id: h for h in result.analysis.hypotheses}
    assert by_id["fake_invoices"].verdict == "supported"


def test_timing_gap_is_never_high():
    assert investigate(BORROWERS / "timing_gap").rating.level in ("Low", "Watch")


def test_clean_is_low():
    assert investigate(BORROWERS / "clean").rating.level == "Low"
