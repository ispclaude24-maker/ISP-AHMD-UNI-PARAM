"""The arithmetic: growth rates, days to collect, and red flags. No AI here."""

from dataclasses import dataclass

from .data import Year

# Red flag limits. Change them here only.
GROWTH_GAP_POINTS = 10.0  # owed-by-buyers growth minus sales growth, in percentage points
DAYS_TO_COLLECT_RISE = 5.0  # rise in average days buyers take to pay

DAYS_IN_YEAR = 365


@dataclass(frozen=True)
class Metrics:
    earlier: Year
    later: Year
    sales_growth_pct: float
    owed_growth_pct: float
    growth_gap_points: float
    days_to_collect_earlier: float
    days_to_collect_later: float

    @property
    def days_to_collect_change(self) -> float:
        return self.days_to_collect_later - self.days_to_collect_earlier


def _growth_pct(before: float, after: float) -> float:
    return (after - before) / before * 100


def _days_to_collect(y: Year) -> float:
    return y.owed_by_buyers / y.sales * DAYS_IN_YEAR


def compute(earlier: Year, later: Year) -> Metrics:
    sales_growth = _growth_pct(earlier.sales, later.sales)
    owed_growth = _growth_pct(earlier.owed_by_buyers, later.owed_by_buyers)
    return Metrics(
        earlier=earlier,
        later=later,
        sales_growth_pct=sales_growth,
        owed_growth_pct=owed_growth,
        growth_gap_points=owed_growth - sales_growth,
        days_to_collect_earlier=_days_to_collect(earlier),
        days_to_collect_later=_days_to_collect(later),
    )


def red_flags(m: Metrics) -> list[str]:
    flags = []
    if m.growth_gap_points >= GROWTH_GAP_POINTS:
        flags.append(
            f"Money owed by buyers grew {m.owed_growth_pct:.0f}% while sales grew "
            f"{m.sales_growth_pct:.0f}%, a gap of {m.growth_gap_points:.0f} points "
            f"(limit {GROWTH_GAP_POINTS:.0f})."
        )
    if m.days_to_collect_change >= DAYS_TO_COLLECT_RISE:
        flags.append(
            f"Buyers take {m.days_to_collect_later:.0f} days to pay on average, up from "
            f"{m.days_to_collect_earlier:.0f} (a rise of {m.days_to_collect_change:.0f} days; "
            f"limit {DAYS_TO_COLLECT_RISE:.0f})."
        )
    return flags
