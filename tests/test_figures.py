import pytest

from agent import figures
from agent.data import Month, load_case, load_figures

from conftest import BORROWERS

HEADER = "month,itc_claimed_3b,itc_available_2b,output_tax,purchases\n"


def months(rows):
    """rows: (claimed, available, output_tax, purchases) per month, from 2025-10."""
    return [Month(f"2025-{10 + i:02d}" if i < 3 else f"2026-{i - 2:02d}", *r) for i, r in enumerate(rows)]


STEADY = (100, 100, 200, 1000)


def test_fake_invoices_raises_gap_total_and_coverage_flags():
    flags = figures.red_flags(load_case(BORROWERS / "fake_invoices").months)
    assert len(flags) == 3
    assert "4 month(s)" in flags[0] and "94%" in flags[0]
    assert "40%" in flags[1]
    assert "4 months in a row" in flags[2]


def test_timing_gap_raises_one_month_flag_only():
    flags = figures.red_flags(load_case(BORROWERS / "timing_gap").months)
    assert len(flags) == 1 and "2025-12" in flags[0]


def test_clean_has_no_flags():
    assert figures.red_flags(load_case(BORROWERS / "clean").months) == []


def test_month_gap_limit_is_strictly_above_10_percent():
    assert figures.red_flags(months([(110, 100, 200, 1000)] + [STEADY] * 5)) == []
    assert len(figures.red_flags(months([(111, 100, 200, 1000)] + [STEADY] * 5))) == 1


def test_coverage_needs_three_months_in_a_row():
    high = (190, 190, 200, 1000)  # 95% of output tax
    below = (170, 170, 200, 1000)  # 85%: under the limit, and no jump either way
    assert figures.red_flags(months([high, high, below, high, high, below])) == []
    assert "3 months in a row" in figures.red_flags(months([below, high, high, high, below, below]))[0]


def test_jump_in_credit_without_purchases():
    rows = [STEADY, (160, 160, 400, 1100)] + [STEADY] * 4
    assert any("rose 60%" in f for f in figures.red_flags(months(rows)))
    rows = [STEADY, (160, 160, 400, 1300)] + [STEADY] * 4  # purchases rose 30%
    assert not any("rose" in f for f in figures.red_flags(months(rows)))


def test_credit_with_nothing_in_2b_is_flagged():
    flags = figures.red_flags(months([(50, 0, 200, 1000)] + [STEADY] * 5))
    assert "all of it" in flags[0]


@pytest.mark.parametrize("body, message", [
    ("2025-10,1,1,1,1\n" * 1 + "".join(f"2025-{m},1,1,1,1\n" for m in (11, 12)), "at least 6 months"),
    ("".join(f"2025-{m:02d},1,1,1,1\n" for m in (1, 2, 3, 4, 5, 5)), "appears twice"),
    ("".join(f"2025-{m:02d},1,1,{0 if m == 3 else 1},1\n" for m in range(1, 7)), "output_tax must be above zero"),
    ("".join(f"2025-{m:02d},x,1,1,1\n" for m in range(1, 7)), "not a number"),
    ("".join(f"March {m},1,1,1,1\n" for m in range(1, 7)), "must look like"),
])
def test_thin_or_broken_figures_stop_with_a_clear_error(tmp_path, body, message):
    p = tmp_path / "figures.csv"
    p.write_text(HEADER + body)
    with pytest.raises(ValueError, match=message):
        load_figures(p)


def test_missing_column_is_named(tmp_path):
    p = tmp_path / "figures.csv"
    p.write_text("month,itc_claimed_3b\n2025-01,1\n")
    with pytest.raises(ValueError, match="itc_available_2b"):
        load_figures(p)
