# LedgerLens wireframes

The analyst flow, one screen per step, on the synthetic `fake_invoices` sample case. Each image is a capture of the clickable front end in [prototype/index.html](../../prototype/index.html), so the two never drift apart.

| Step | Screen | What the **Analyst** does |
|---|---|---|
| 1 | [Open a case](1-case.png) | Picks a sample or uploads `figures.csv`, `evidence.csv` and, optionally, the purchase register and GSTR-2B JSON. Each **Evidence item** is tagged as a **Statement** or **Independent evidence**. Chooses free paste mode or the paid API. |
| 2 | [Red flags](2-flags.png) | Sees the **ITC gap**, the **Red flags** raised by the fixed limits, the month-by-month table and, when matching ran, the **Suppliers** behind the unbacked credit. |
| 3 | [Ask Claude](3-ask.png) | Copies the question into claude.ai and pastes the reply back. Skipped in automatic mode, or when there are no red flags. |
| 4 | [Report](4-report.png) | Reads the Low / Watch / High rating, each **Hypothesis** with its verdict, the next checks and the questions for the borrower and named suppliers. |

To open one screen directly, add the case and step to the prototype's address, for example `prototype/index.html#timing_gap/report`. Steps: `case`, `flags`, `ask`, `report`.

Claude's verdicts on the report screen are hard-coded examples, not a live run.

![Open a case](1-case.png)
![Red flags](2-flags.png)
![Ask Claude](3-ask.png)
![Report](4-report.png)

## Earlier wireframes

[earlier-business-side.pdf](earlier-business-side.pdf) and the team's Figma file show the earlier business-side design (upload, reconcile, supplier follow-ups, ITC summary). The project has since moved to the lender side, shown above.
