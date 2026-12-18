# LedgerLens – raw wireframe front end

A clickable copy of the five raw Figma wireframes, kept exactly as drawn:
same screens, wording, numbers and numbered notes. Nothing extra is added.

Live: https://ispclaude24-maker.github.io/ISP-AHMD-UNI-PARAM/prototype-wireframe/
Figma: https://www.figma.com/design/v1NzkUg8fWtg6jKlkunQpM/LedgerLens-%E2%80%93-Raw-wireframes

| Screen | Link | What you can click |
|---|---|---|
| 1 · Upload & ingest | `#upload` | Browse files, confirm the "Check" mapping, **Use sample files**, **Run reconciliation** |
| 2 · Reconciliation dashboard | `#reconcile` | Filter chips, search, open INV/0871, Export to Excel (CSV), Ask |
| 3 · Invoice detail & agent reasoning | `#invoice` | Pick a decision, Save decision, Draft email to supplier |
| 4 · Supplier follow-ups | `#suppliers` | Pick a draft, switch tone, Edit, Skip, Approve & send, bulk approve |
| 5 · ITC summary report | `#report` | Reviewer name + checkbox unlock **Approve report**, Download PDF (print) / Excel (CSV) |

Demo limits: the data is the wireframe's sample data, no email is ever sent, and
"Ask" is not connected to an AI. For the version with the GSTIN edge cases
(same-name firms, invalid GSTINs, duplicates), see `../prototype-business/`.
