# LedgerLens serves the lender's credit analyst, and the matching engine becomes an evidence source

LedgerLens started as the MSME's own tool for reconciling its purchase register against GSTR-2B, drafting supplier emails and deciding which credit to claim. The real failure we want to fix sits with the lender: an analyst sees odd input tax credit, hears a reassuring story from the borrower or a supplier, and moves on until the loan turns bad. So LedgerLens became a lender-side detective. The parsers and the deterministic matching engine are kept, because when the analyst has the borrower's purchase register and GSTR-2B, the engine's match results are strong independent evidence; matching stays fixed rules so the same files always give the same evidence.

## Considered Options

- **Keep the MSME-side reconciliation (supplier drafts, approval-gated claim/defer summary) alongside the detective.** Rejected: it serves the borrower, not the analyst, and splits a small team's effort across two products.
- **Pivot and delete the reconciliation code.** Rejected: the matching engine already does the hardest GST work and gives the detective evidence the borrower cannot shape.
- **Earlier decision (dropped): Claude drafts supplier emails and nothing is sent without approval.** Dropped with the pivot, since LedgerLens no longer writes to suppliers.
