# LedgerLens business-side front end

A clickable front end of the five raw wireframe screens (`docs/wireframes/raw/`): **Upload → Reconcile → Invoice detail → Supplier follow-ups → Report**. One HTML file, no install, synthetic data only.

Open `index.html` in a browser, click **Use sample files**, then **Run reconciliation**. Direct links: `#upload`, `#reconcile`, `#invoice/<id>`, `#suppliers`, `#report`.

### Five sample companies

Pick one under **Sample company** on the upload screen, or open the page with `?demo=`:

| Demo | Link | What it shows |
|---|---|---|
| Shah Industries (default) | `?demo=shah` | A full month, about 370 invoices, every case below |
| Demo 1, Navrang Textiles | `?demo=clean` | A calm month: 42 invoices, 39 matched, 2 late from one supplier, 1 amount 5% short, 1 credit note |
| Demo 2, Sabarmati Foods | `?demo=trap` | The GSTIN traps: two firms called Krishna Traders (never matched), two called Shree Steel Traders (each matched to its own GSTIN), an invoice filed under the supplier's other-state GSTIN, a typo in a GSTIN's check digit, one GSTIN written under two names, one invoice booked twice |
| Demo 3, Kutch Engineering | `?demo=late` | About 90 invoices: Anjar Tools late five months running, five amounts 8% short, three credits in 2B the books never recorded |
| Demo 4, Rajkot Auto Components | `?demo=inter` | About 65 invoices, mostly IGST: two credit notes, a duplicate, a GSTIN typo, a supplier with no email and two late invoices, credit only 2B knows about |


## The one rule: a supplier is its GSTIN

Firms can share a name, and one firm can be written several ways. So LedgerLens **matches suppliers by GSTIN only**. The name is shown, never used to match.

| What happens | Example in the sample | What LedgerLens does |
|---|---|---|
| Two different firms with the same name | Shree Steel Traders, Gujarat `24BBBBB1111B1ZT` and Mumbai `27BBBPS2222Q1ZC` | Kept apart. Both rows carry a “Same name as another GSTIN” badge. |
| Same name **and** same invoice number, different PAN | Krishna Traders `KT-77`: books under `24KKKKK…`, 2B under `24LLLLL…` | Not matched. Shown as Missing in 2B and Missing in books, with a note to ask the supplier which GSTIN is theirs. |
| One firm, two spellings | “Rathod Elec.” in books, “RATHOD ELECTRICALS PVT LTD” in 2B, one GSTIN | One supplier. Badge: “Name differs in 2B”. |
| Same company (PAN), other registration | Gujarat Chem Supplies: invoice shows `…D1Z…`, filed under `…D2Z…` | **Wrong GSTIN**. Not claimed until a person confirms; email asks the supplier to correct it. |
| GSTIN typo in the books | Sai Enterprises: last character (check digit) wrong | **Invalid GSTIN**, with the likely correct GSTIN from 2B suggested. Never fixed automatically. |
| GSTIN missing in the books | — | Invalid GSTIN; credit held back. |
| Register has no GSTIN column | “Try a problem file” › Register without GSTIN column | Upload refused: without GSTINs nothing can be matched safely. |
| Same invoice booked twice | Bharat Plastics `BP/2207` | Second entry is a **Duplicate**; claimed once. |
| Invoice number written differently | `INV/24-25/0871` vs `INV-871`; `RE/24/310` vs `RE/24/0310` | Compared within the same GSTIN only, after dropping separators, leading zeros and the financial year; date must be within the window. |
| 2B of another company | “Try a problem file” › 2B of another company | Upload refused: recipient GSTIN ≠ your GSTIN. |
| 2B of another month | “Try a problem file” › 2B of October | Upload refused: period mismatch. |
| Not a 2B JSON / Excel or Tally file | “2B that isn’t JSON”, or a `.xlsx` | Clear message: download the JSON from the portal; save Excel/Tally as CSV. |
| Credit notes | Ganesh Paints `CN-12` | Negative tax; reduces the claim. |
| Supplier has no email on file | Agarwal Hardware | Draft can’t be approved until an email is added. |
| Report approved without review | — | Approve needs a reviewer name and the checkbox; downloads unlock only after approval, which is logged. |

GSTIN validity uses the format (2-digit state code, PAN, entity, `Z`, check digit) and the official check-digit calculation.

Academic prototype. Not tax advice. Emails are never sent; approvals are only logged on the page.
