# Borrower Detective (LedgerLens module)

Reads a borrower's `figures.csv` and `evidence.csv`, tests several explanations for odd numbers against the evidence, and writes a report for the credit analyst to read before phoning the owner. Terms are defined in [GLOSSARY.md](../../../GLOSSARY.md); the two key rules are explained in [docs/adr/0001](../../../docs/adr/0001-owner-claims-and-rule-based-rating.md).

The steps run as a LangGraph workflow ([graph.py](graph.py)): load, measure, analyse with Claude (skipped when nothing looks odd), rate, report.

## Setup (Windows, from the repo root)

```powershell
py -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev]"
```

Sign in to the Claude API: run `ant auth login`, or set `ANTHROPIC_API_KEY`.

## Run

```powershell
.venv\Scripts\detective data\sample\detective\quarter_end_returns
```

The report is written to `reports\<case>.md`. Add `--model claude-opus-5-5` for hard cases, and `--out <path>` to write it somewhere else.

A case with no red flags is rated Low without calling Claude.

Or use the LedgerLens app, which can also take uploaded files:

```powershell
.venv\Scripts\streamlit run src\app.py
```

## Test

```powershell
.venv\Scripts\python -m pytest -q
```

The tests use a fake Claude client and cost nothing. To check the three sample cases against the real API (this costs money), set `DETECTIVE_LIVE=1` first.
