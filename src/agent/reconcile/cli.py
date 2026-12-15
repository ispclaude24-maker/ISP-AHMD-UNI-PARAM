"""Command line: reconcile <purchase-register> <gstr2b.json> [--company ...]

Drafts are listed for review; the summary file is written only with --approve-all,
which is for demos. The Streamlit page is where a person approves each draft.
"""

import argparse
import sys
from dataclasses import dataclass
from pathlib import Path

from matching import Finding, Summary

from .drafting import DEFAULT_MODEL, Draft, DraftError
from .graph import build_graph
from .report import render


@dataclass
class Result:
    findings: list[Finding]
    summary: Summary
    drafts: list[Draft]


def run(register: Path, gstr2b: Path, company: str = "", client=None, model: str = DEFAULT_MODEL) -> Result:
    state = build_graph(client, model).invoke(
        {"register": Path(register), "gstr2b": Path(gstr2b), "company": company})
    return Result(state["findings"], state["summary"], state.get("drafts", []))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Reconcile a purchase register against GSTR-2B.")
    parser.add_argument("register", type=Path)
    parser.add_argument("gstr2b", type=Path)
    parser.add_argument("--company", default="", help="your company name, used in the emails")
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--period", default="", help="label for the summary, e.g. 'March 2026'")
    parser.add_argument("--approve-all", action="store_true", help="demo only: approve every draft and write the summary")
    parser.add_argument("--out", type=Path, default=Path("reports") / "itc_summary.md")
    args = parser.parse_args(argv)

    try:
        result = run(args.register, args.gstr2b, args.company, model=args.model)
    except (DraftError, ValueError, FileNotFoundError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    except Exception as e:  # missing credentials, network errors
        print(f"error: could not reach Claude: {e}. Run `ant auth login` or set ANTHROPIC_API_KEY.", file=sys.stderr)
        return 1

    s = result.summary
    print(f"Claim Rs {s.itc_claimable:,.2f}; defer Rs {s.itc_deferred:,.2f}; at risk Rs {s.itc_at_risk:,.2f}.")
    for d in result.drafts:
        print(f"\n[{d.priority}] {d.supplier}: {d.explanation}\n  Subject: {d.subject}")
    if not args.approve_all:
        print("\nNothing sent. Approve the drafts in the Streamlit page to export the summary.")
        return 0
    for d in result.drafts:
        d.decision = "approved"
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(render(args.period or "this month", result.findings, s, result.drafts), encoding="utf-8")
    print(f"Summary written to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
