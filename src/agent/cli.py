"""Command line.

Free (default), in two steps:
    ledgerlens <case-folder>                      writes the question to reports/<case>.prompt.txt
    ledgerlens <case-folder> --answer reply.txt   reads Claude's reply from claude.ai, writes the report

Automatic, with a paid Claude API key:
    ledgerlens <case-folder> --api [--model ...]
"""

import argparse
import sys
from dataclasses import dataclass
from pathlib import Path

from .analysis import DEFAULT_MODEL, Analysis, AnalysisError
from .data import EvidenceItem
from .graph import build_graph
from .rating import Rating

CLAUDE_URL = "https://claude.ai/new"


@dataclass
class Result:
    rating: Rating
    flags: list[str]
    evidence: list[EvidenceItem]
    analysis: Analysis | None
    report: str


@dataclass
class Prepared:
    """Paste mode, first step: either the question for claude.ai, or (no red flags) the finished result."""
    prompt: str | None
    result: Result | None


def _result(s) -> Result:
    return Result(s["rating"], s["flags"], s["evidence"], s.get("analysis"), s["report"])


def investigate(folder: Path, client=None, model: str = DEFAULT_MODEL) -> Result:
    """Automatic mode: calls the Claude API (paid)."""
    return _result(build_graph(client, model).invoke({"folder": Path(folder)}))


def prepare(folder: Path) -> Prepared:
    """Paste mode, step 1 (free): the question to paste into claude.ai."""
    s = build_graph().invoke({"folder": Path(folder), "paste": True})
    if "report" in s:  # nothing looked odd, so there is nothing to ask
        return Prepared(None, _result(s))
    return Prepared(s["prompt"], None)


def finish(folder: Path, answer_text: str) -> Result:
    """Paste mode, step 2 (free): Claude's reply from claude.ai, checked and rated."""
    if not answer_text.strip():
        raise AnalysisError("The pasted answer is empty.")
    return _result(build_graph().invoke({"folder": Path(folder), "answer_text": answer_text}))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Investigate a borrower's GST input tax credit.")
    parser.add_argument("case", type=Path, help="folder with figures.csv, evidence.csv and optionally "
                        "purchase_register.csv + gstr2b.json, and/or a scans/ folder of invoice photos or PDFs)")
    parser.add_argument("--answer", type=Path, help="file holding Claude's reply from claude.ai")
    parser.add_argument("--api", action="store_true", help="call the Claude API directly (paid)")
    parser.add_argument("--model", default=DEFAULT_MODEL,
                        help=f"with --api: Claude model (default {DEFAULT_MODEL}; claude-opus-5-5 for hard cases)")
    parser.add_argument("--out", type=Path, help="report path (default reports/<case>.md)")
    args = parser.parse_args(argv)
    out = args.out or Path("reports") / f"{args.case.name}.md"

    try:
        if args.api:
            result = investigate(args.case, model=args.model)
        elif args.answer:
            result = finish(args.case, args.answer.read_text(encoding="utf-8"))
        else:
            prepared = prepare(args.case)
            result = prepared.result
            if result is None:
                prompt_file = out.with_suffix(".prompt.txt")
                prompt_file.parent.mkdir(parents=True, exist_ok=True)
                prompt_file.write_text(prepared.prompt, encoding="utf-8")
                print(f"Red flags found. The question for Claude is in {prompt_file}.")
                print(f"1. Open {CLAUDE_URL} (the free plan works) and paste the whole file as one message.")
                print("2. Save Claude's reply to a text file, for example reply.txt.")
                print(f"3. Run: ledgerlens {args.case} --answer reply.txt")
                return 0
    except (AnalysisError, ValueError, FileNotFoundError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    except Exception as e:  # missing credentials, network errors (API mode)
        print(f"error: could not reach Claude: {e}. Use the free mode (leave out --api), "
              "or set ANTHROPIC_API_KEY.", file=sys.stderr)
        return 1

    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(result.report, encoding="utf-8")
    print(f"Risk rating: {result.rating.level}. {result.rating.reason}")
    print(f"Report written to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
