"""Command line: detective <case-folder> [--model ...] [--out ...]"""

import argparse
import sys
from dataclasses import dataclass
from pathlib import Path

from . import figures
from .analysis import DEFAULT_MODEL, Analysis, AnalysisError, build_user_message, \
    call_claude, check_and_enforce
from .data import load_case
from .rating import NO_RED_FLAGS, Rating, rate
from .report import render


@dataclass
class Result:
    rating: Rating
    analysis: Analysis | None
    report: str


def investigate(folder: Path, client=None, model: str = DEFAULT_MODEL) -> Result:
    (earlier, later), evidence = load_case(folder)
    m = figures.compute(earlier, later)
    flags = figures.red_flags(m)

    analysis = None
    rating = NO_RED_FLAGS
    if flags:
        if client is None:
            import anthropic
            client = anthropic.Anthropic()
        raw = call_claude(client, build_user_message(m, flags, evidence), model)
        analysis = check_and_enforce(raw, evidence)
        rating = rate(analysis.hypotheses)

    return Result(rating, analysis, render(folder.name, m, flags, evidence, rating, analysis))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Investigate a borrower's odd numbers.")
    parser.add_argument("case", type=Path, help="folder holding figures.csv and evidence.csv")
    parser.add_argument("--model", default=DEFAULT_MODEL,
                        help=f"Claude model (default {DEFAULT_MODEL}; claude-opus-5-5 for hard cases)")
    parser.add_argument("--out", type=Path, help="report path (default reports/<case>.md)")
    args = parser.parse_args(argv)

    try:
        result = investigate(args.case, model=args.model)
    except (AnalysisError, ValueError, FileNotFoundError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1

    out = args.out or Path("reports") / f"{args.case.name}.md"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(result.report, encoding="utf-8")
    print(f"Risk rating: {result.rating.level}. {result.rating.reason}")
    print(f"Report written to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
