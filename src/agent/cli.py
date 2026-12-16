"""Command line: ledgerlens <case-folder> [--model ...] [--out ...]"""

import argparse
import sys
from dataclasses import dataclass
from pathlib import Path

from .analysis import DEFAULT_MODEL, Analysis, AnalysisError
from .data import EvidenceItem
from .graph import build_graph
from .rating import Rating


@dataclass
class Result:
    rating: Rating
    flags: list[str]
    evidence: list[EvidenceItem]
    analysis: Analysis | None
    report: str


def investigate(folder: Path, client=None, model: str = DEFAULT_MODEL) -> Result:
    s = build_graph(client, model).invoke({"folder": Path(folder)})
    return Result(s["rating"], s["flags"], s["evidence"], s.get("analysis"), s["report"])


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Investigate a borrower's GST input tax credit.")
    parser.add_argument("case", type=Path, help="folder with figures.csv, evidence.csv and optionally "
                        "purchase_register.csv + gstr2b.json")
    parser.add_argument("--model", default=DEFAULT_MODEL,
                        help=f"Claude model (default {DEFAULT_MODEL}; claude-opus-5-5 for hard cases)")
    parser.add_argument("--out", type=Path, help="report path (default reports/<case>.md)")
    args = parser.parse_args(argv)

    try:
        result = investigate(args.case, model=args.model)
    except (AnalysisError, ValueError, FileNotFoundError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    except Exception as e:  # missing credentials, network errors
        print(f"error: could not reach Claude: {e}. Run `ant auth login` or set ANTHROPIC_API_KEY.",
              file=sys.stderr)
        return 1

    out = args.out or Path("reports") / f"{args.case.name}.md"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(result.report, encoding="utf-8")
    print(f"Risk rating: {result.rating.level}. {result.rating.reason}")
    print(f"Report written to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
