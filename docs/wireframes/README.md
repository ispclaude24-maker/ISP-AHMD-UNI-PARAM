# LedgerLens wireframes

The analyst flow, one screen per step, on the synthetic `fake_invoices` sample case. Each image is a capture of the clickable front end in [prototype/index.html](../../prototype/index.html), so the two never drift apart.

| Step | Screen | What the **Analyst** does |
|---|---|---|
| 1 | [Open a case](1-case.png) | Picks a sample or uploads `figures.csv`, `evidence.csv` and, optionally, the purchase register and GSTR-2B JSON. Each **Evidence item** is tagged as a **Statement** or **Independent evidence**. Chooses free paste mode or the paid API. |
| 2 | [Red flags](2-flags.png) | Sees the **ITC gap**, the **Red flags** raised by the fixed limits, the month-by-month table and, when matching ran, the **Suppliers** behind the unbacked credit. |
| 3 | [Ask Claude](3-ask.png) | Copies the question into claude.ai and pastes the reply back. Skipped in automatic mode, or when there are no red flags. |
| 4 | [Report](4-report.png) | Reads the Low / Watch / High rating, each **Hypothesis** with its verdict, the next checks and the questions for the borrower and named suppliers. |

Try it live at https://ispclaude24-maker.github.io/ISP-AHMD-UNI-PARAM/prototype/. To open one screen directly, add the case and step to the address, for example [https://ispclaude24-maker.github.io/ISP-AHMD-UNI-PARAM/prototype/#timing_gap/report](https://ispclaude24-maker.github.io/ISP-AHMD-UNI-PARAM/prototype/#timing_gap/report). Steps: `case`, `flags`, `ask`, `report`.

Claude's verdicts on the report screen are hard-coded examples, not a live run.

![Open a case](1-case.png)
![Red flags](2-flags.png)
![Ask Claude](3-ask.png)
![Report](4-report.png)

## Raw wireframes (Figma)

The team's first wireframes, from the Figma file [LedgerLens – Raw wireframes](https://www.figma.com/design/v1NzkUg8fWtg6jKlkunQpM/LedgerLens-%E2%80%93-Raw-wireframes). They show the earlier business-side design, where a business reconciles its own input tax credit. The project has since moved to the lender side, shown above.

| # | Screen | What it covers |
|---|---|---|
| 1 | [Upload and ingest](raw/1-upload.png) | Pick the return period, upload the purchase register and GSTR-2B JSON, check the column mapping and matching rules. |
| 2 | [Reconciliation dashboard](raw/2-dashboard.png) | Credit to claim and credit at risk, with every invoice that needs attention and the agent’s suggested action. |
| 3 | [Invoice detail and agent reasoning](raw/3-invoice-detail.png) | Books and GSTR-2B side by side, why the agent flagged the invoice, the claim decision and the supplier’s history. |
| 4 | [Supplier follow-ups](raw/4-supplier-follow-ups.png) | Draft emails sorted by credit at risk; nothing is sent until someone approves it. |
| 5 | [ITC summary report](raw/5-itc-summary.png) | One-page report of credit claimed and deferred, suppliers to chase and the agent’s notes, approved before export. |

These screens are now a clickable front end: [prototype-business](../../prototype-business/index.html), with captures in [business-frontend/](business-frontend/). The same five screens are in [earlier-business-side.pdf](earlier-business-side.pdf). The presentation of them, with each presenter’s script in the speaker notes, is [raw-wireframes-presentation.pptx](raw-wireframes-presentation.pptx) ([PDF](raw-wireframes-presentation.pdf)).

![Upload and ingest](raw/1-upload.png)
![Reconciliation dashboard](raw/2-dashboard.png)
![Invoice detail and agent reasoning](raw/3-invoice-detail.png)
![Supplier follow-ups](raw/4-supplier-follow-ups.png)
![ITC summary report](raw/5-itc-summary.png)
