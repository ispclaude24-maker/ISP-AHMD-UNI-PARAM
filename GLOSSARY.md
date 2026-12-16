# ITC Reconciliation

LedgerLens's language for matching a company's purchase register against GSTR-2B and deciding which input tax credit to claim.

**Purchase register**:
The company's own record of supplier invoices, from Excel, CSV or Tally.
_Avoid_: Books export, ledger

**GSTR-2B**:
The auto-drafted statement of input tax credit on the GST portal, built from what **Suppliers** filed.
_Avoid_: 2B file, portal data

**Supplier**:
A business that sells to the company and files the invoices that appear in **GSTR-2B**.
_Avoid_: Vendor, party

**Finding**:
The result of matching one invoice across the **Purchase register** and **GSTR-2B**, with a classification: matched, amount mismatch, missing in 2B, missing in books, or wrong GSTIN.
_Avoid_: Mismatch, exception

**ITC at risk**:
Credit already booked that **GSTR-2B** does not support, which may have to be reversed with interest.
_Avoid_: Exposure

**Claim / defer**:
Whether the credit on a **Finding** is safe to claim this month or should wait until the difference is resolved. Set by fixed rules.
_Avoid_: Approve, reject

**Supplier draft**:
A follow-up email to a **Supplier**, written by Claude and never sent until a person approves it.
_Avoid_: Auto-email, notification
