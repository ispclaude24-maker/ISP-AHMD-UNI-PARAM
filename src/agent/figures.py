"""The arithmetic and the red flag limits. No AI here."""

from dataclasses import dataclass

from .data import Month

# Red flag limits. Change them here only.
MONTH_GAP_PCT = 10.0  # ITC gap in any one month, as % of credit GSTR-2B backs
TOTAL_GAP_PCT = 5.0  # ITC gap across the whole period
COVERAGE_PCT = 90.0  # credit claimed as % of output tax...
COVERAGE_MONTHS = 3  # ...for this many months in a row
JUMP_PCT = 50.0  # month-on-month rise in credit claimed...
PURCHASES_RISE_PCT = 20.0  # ...while purchases rise by less than this


@dataclass(frozen=True)
class MonthView:
    month: Month
    gap: float
    gap_pct: float  # inf when GSTR-2B backs nothing but credit was claimed
    coverage_pct: float


def _pct(part: float, whole: float) -> float:
    if whole == 0:
        return 0.0 if part <= 0 else float("inf")
    return part / whole * 100


def view(months: list[Month]) -> list[MonthView]:
    return [MonthView(m, m.itc_claimed - m.itc_available,
                      _pct(m.itc_claimed - m.itc_available, m.itc_available),
                      _pct(m.itc_claimed, m.output_tax)) for m in months]


def total_gap_pct(months: list[Month]) -> float:
    claimed = sum(m.itc_claimed for m in months)
    available = sum(m.itc_available for m in months)
    return _pct(claimed - available, available)


def _fmt(pct: float) -> str:
    return "all of it" if pct == float("inf") else f"{pct:.0f}%"


def red_flags(months: list[Month]) -> list[str]:
    views = view(months)
    flags = []

    over = [v for v in views if v.gap_pct > MONTH_GAP_PCT]
    if over:
        worst = max(over, key=lambda v: v.gap_pct)
        flags.append(
            f"Credit claimed in GSTR-3B exceeded what GSTR-2B backs by more than {MONTH_GAP_PCT:.0f}% in "
            f"{len(over)} month(s): {', '.join(v.month.label for v in over)}. "
            f"Worst: {worst.month.label}, unbacked {_fmt(worst.gap_pct)} (Rs {worst.gap:,.0f}).")

    total = total_gap_pct(months)
    if total > TOTAL_GAP_PCT:
        flags.append(f"Across the period, credit claimed exceeded what GSTR-2B backs by {_fmt(total)} "
                     f"(limit {TOTAL_GAP_PCT:.0f}%).")

    run, best = [], []
    for v in views:
        run = run + [v] if v.coverage_pct > COVERAGE_PCT else []
        best = run if len(run) > len(best) else best
    if len(best) >= COVERAGE_MONTHS:
        flags.append(
            f"Credit claimed covered more than {COVERAGE_PCT:.0f}% of output tax for {len(best)} months in a row "
            f"({best[0].month.label} to {best[-1].month.label}), so almost no GST was paid in cash.")

    for prev, cur in zip(months, months[1:]):
        if prev.itc_claimed <= 0 or prev.purchases <= 0:
            continue
        itc_rise = _pct(cur.itc_claimed - prev.itc_claimed, prev.itc_claimed)
        buy_rise = _pct(cur.purchases - prev.purchases, prev.purchases)
        if itc_rise > JUMP_PCT and buy_rise < PURCHASES_RISE_PCT:
            flags.append(f"In {cur.label}, credit claimed rose {itc_rise:.0f}% while "
                         f"purchases rose only {buy_rise:.0f}%.")
    return flags
