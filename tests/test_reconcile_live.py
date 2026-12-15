"""Runs the march_2026 sample through the real Claude API. Costs money: set RECONCILE_LIVE=1."""

import os

import pytest

from agent.reconcile.cli import run

from conftest import ITC_CASES

pytestmark = pytest.mark.skipif(os.environ.get("RECONCILE_LIVE") != "1",
                                reason="set RECONCILE_LIVE=1 to call the real API")


def test_march_2026_drafts_name_every_invoice():
    result = run(ITC_CASES / "march_2026" / "purchase_register.csv", ITC_CASES / "march_2026" / "gstr2b.json")
    assert {d.supplier for d in result.drafts} == {"Bharat Steel", "Dev Chemicals", "Eastern Logistics"}
