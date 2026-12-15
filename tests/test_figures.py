import pytest

from agent.detective import figures
from agent.detective.data import load_case


def metrics(folder):
    (earlier, later), _ = load_case(folder)
    return figures.compute(earlier, later)


def test_quarter_end_numbers(cases):
    m = metrics(cases / "quarter_end_returns")
    assert m.sales_growth_pct == pytest.approx(18.0)
    assert m.owed_growth_pct == pytest.approx(34.06, abs=0.01)
    assert m.days_to_collect_earlier == pytest.approx(41.98, abs=0.01)
    assert m.days_to_collect_later == pytest.approx(47.69, abs=0.01)
    assert len(figures.red_flags(m)) == 2


def test_clean_case_has_no_red_flags(cases):
    assert figures.red_flags(metrics(cases / "clean")) == []


def test_industry_shift_raises_red_flags(cases):
    assert len(figures.red_flags(metrics(cases / "industry_shift"))) == 2


def test_limits_are_inclusive():
    from agent.detective.data import Year
    # owed growth 20%, sales growth 10% -> gap exactly 10 points
    m = figures.compute(Year("a", 100, 10), Year("b", 110, 12))
    assert any("gap of 10 points" in f for f in figures.red_flags(m))
