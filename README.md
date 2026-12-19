# ISP-AHMD-UNI-PARAM

**LedgerLens: an agentic AI detective for lenders checking an Indian MSME borrower's GST input tax credit (ITC)**

ISP 2026 group project, Ahmedabad University.

## The problem

When an MSME borrower's GST input tax credit looks odd, a bank's credit analyst often phones the borrower or a supplier, hears a reassuring story ("the supplier just filed late"), and moves on. The real problem, such as credit taken on fake invoices or from shell suppliers, only surfaces when the loan turns stressed or goes bad.

## What LedgerLens does

LedgerLens reads a borrower's GST figures and the evidence the analyst has collected, and writes a report to read **before** the call:

1. **Measures:** compares, month by month, the credit claimed in GSTR-3B with the credit GSTR-2B backs, and with the tax the borrower owes. It raises red flags when the gap passes 10% in a month or 5% over the period, when credit covers more than 90% of output tax for three months running, or when credit jumps 50% without matching purchases.
2. **Matches (optional):** when the analyst also has the borrower's purchase register and GSTR-2B file, a deterministic matching engine pairs the invoices and turns the result into evidence, including which suppliers are behind the unbacked credit.
3. **Tests explanations:** Claude tests six known patterns (timing gap, clerical error, supplier not filing, blocked or ineligible credit, fake invoices, circular trading) and any it adds, each against what it would predict. Anything the borrower or a supplier says is a *statement* and never counts as evidence.
4. **Rates:** gives a Low / Watch / High risk rating by fixed rules, so the same evidence always gives the same rating.
5. **Advises:** lists the next checks and the questions to ask, split between the borrower and named suppliers.

**Free by default.** LedgerLens prepares the question for Claude; the analyst pastes it into [claude.ai](https://claude.ai) (the free plan works) and pastes the reply back. The code then checks the reply and applies the rating rules exactly as in automatic mode. With a paid Claude API key, automatic mode skips the copy-paste.

See [GLOSSARY.md](GLOSSARY.md) for the terms and [docs/adr/](docs/adr/) for why LedgerLens works this way.

## Why agentic

The arithmetic and the matching are fixed rules. The agent adds the judgment a hurried analyst skips: thinking of every explanation that fits the numbers, working out what each one would leave behind in GST, bank and e-way bill records, and checking the evidence against all of them before believing any.

## Architecture

```
figures.csv ──────► Red flag limits ──┐
evidence.csv ─────────────────────────┤
Purchase register ─┐                  ├─► Claude: test explanations ─► Fixed rating rules ─► Report
GSTR-2B JSON ──────┴─► Matching engine┘          (statements carry no weight)
```

- **Language:** Python
- **Workflow:** LangGraph (load, measure, match, analyse, rate, report)
- **Model:** Claude, free through claude.ai (paste mode, the default), or automatically through the official Anthropic SDK with a paid key (Sonnet 5.5 by default, Opus 5.5 for hard cases)
- **Data handling:** pandas, rapidfuzz for fuzzy invoice matching
- **Interface:** Streamlit page and a `ledgerlens` command
- **Data:** synthetic sample data only, no real taxpayer information

## Input

One folder per borrower:

| File | Contents |
|---|---|
| `figures.csv` | At least 6 months: `month` (YYYY-MM), `itc_claimed_3b`, `itc_available_2b`, `output_tax`, `purchases` |
| `evidence.csv` | `id`, `source`, `finding`, one row per observation |
| `purchase_register.csv` / `.xlsx` (optional) | `supplier_name`, `gstin`, `invoice_no`, `invoice_date`, `taxable_value`, `tax_amount` |
| `gstr2b.json` (optional, with the register) | GSTR-2B JSON downloaded from the GST portal |

## Repository structure

```
ISP-AHMD-UNI-PARAM/
├── data/sample/
│   ├── borrowers/          # Synthetic borrower cases: fake_invoices, timing_gap, clean
│   └── itc/                # A synthetic purchase register + GSTR-2B month
├── src/
│   ├── parsers/            # Readers for the purchase register and GSTR-2B JSON
│   ├── matching/           # Deterministic invoice matching
│   ├── agent/              # Red flags, match evidence, Claude analysis, rating, report, workflow, CLI
│   └── app.py              # Streamlit front end
├── tests/
├── docs/adr/               # Decision records
├── GLOSSARY.md             # Domain terms
└── README.md
```

## Getting started

```bash
git clone https://github.com/paramp1-afk/ISP-AHMD-UNI-PARAM.git
cd ISP-AHMD-UNI-PARAM
```

On Windows:

```powershell
py -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev]"
.venv\Scripts\streamlit run src\app.py
```

In the page, pick a case, click **Investigate**, copy the question into claude.ai, paste Claude's reply back and click **Finish report**. No API key is needed.

To see the screens without installing anything, open the live front end at **https://ispclaude24-maker.github.io/ISP-AHMD-UNI-PARAM/prototype/**, or open [prototype/index.html](prototype/index.html) in a browser. It is a clickable front end of the same flow on the three sample cases; the red flags are computed with the same limits as the code, and Claude's verdicts are illustrative.

The earlier business-side design from the raw wireframes is also clickable: [prototype-business/index.html](prototype-business/index.html), live at **https://ispclaude24-maker.github.io/ISP-AHMD-UNI-PARAM/prototype-business/**. It matches suppliers by GSTIN only; [its README](prototype-business/README.md) lists the edge cases it handles, such as two firms with the same name.

From the terminal, in two steps:

```powershell
.venv\Scripts\ledgerlens data\sample\borrowers\fake_invoices
# paste reports\fake_invoices.prompt.txt into claude.ai, save the reply as reply.txt, then:
.venv\Scripts\ledgerlens data\sample\borrowers\fake_invoices --answer reply.txt
```

The report is written to `reports\<case>.md`. With a paid Claude API key (`ANTHROPIC_API_KEY`), add `--api` to skip the copy-paste. A borrower with no red flags is rated Low without asking Claude. Tests use a fake Claude client and cost nothing (`.venv\Scripts\python -m pytest -q`); set `LEDGERLENS_LIVE=1` to also check the three sample cases against the real API, which costs money.

## Roadmap

- [x] Parsers for the purchase register and GSTR-2B (Tally export still to do)
- [x] Rule-based matching engine
- [x] Red flag limits, match evidence, explanation testing and rule-based risk rating
- [x] Streamlit page and `ledgerlens` command
- [x] Free paste mode through claude.ai
- [ ] First real Claude answers on the three sample cases
- [ ] Testing on more synthetic cases, final report and demo

## Team

| Name | Enrolment No. |
|---|---|
| Devanshu Dadia | AU2310309 |
| Dhwanan Rathod | AU2310041 |
| Raghav Agarawal | AU2310089 |
| Param Patel (repository owner) | AU2310303 |

## Disclaimer

LedgerLens is an academic prototype. It is not tax advice or credit advice, and should not be used to file GST returns or to make real lending decisions.

## Scanned invoices (OCR)

Put photos or PDFs of supplier invoices in a `scans/` folder inside the case folder (with `gstr2b.json`),
or upload them in the Streamlit app. They are read on your machine by RapidOCR, added to the purchase
register for matching, and every doubtful scan is listed in section 6 of the report.
Install once: `pip install -e ".[ocr]"`. Try one file: `python -m parsers.ocr invoice.pdf`
(or `ledgerlens-scan invoice.pdf` after reinstalling). Handwritten notes are not read reliably;
they are left out and listed for a person to type in.

## The agent on the website

`site/agent.html` ("run it") is the same agent as a web page: `site/js/agent.js` is a port of the
Python agent that runs entirely in the visitor's browser. Anyone can add their own `figures.csv`,
`evidence.csv`, purchase register, GSTR-2B JSON and invoice photos (read by Tesseract OCR in the page).
The step that needs Claude stays the free paste-into-claude.ai step. Nothing is sent to a server.

The page's prompt, schema and known patterns come from the Python agent (`site/js/agent-data.js`,
regenerate with `python tools/export_agent_data.py`). Keep the two agents identical by running:

    node tools/check_agent_js.mjs     # same question and report as Python, same matching on 5 businesses
    node tools/fuzz_agent_js.mjs      # odd and broken files must give a plain message, never a crash
