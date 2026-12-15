# Borrower Detective

LedgerLens's lender-side module: it helps a credit analyst find out why a borrower's numbers look odd, before the analyst hears the owner's explanation and moves on.

## People and businesses

**Borrower**:
The business that holds the loan and whose figures are being examined.
_Avoid_: Client, customer, account

**Owner**:
The person who runs the **Borrower** and gives the analyst its explanations.
_Avoid_: Promoter, management

**Buyer**:
A business that buys from the **Borrower** and may owe it money.
_Avoid_: Customer, debtor, client

**Analyst**:
The lender's credit analyst who reads the report and decides what to do next.
_Avoid_: User, reviewer

## Investigation

**Red flag**:
A movement in the **Borrower**'s figures that needs explaining.
_Avoid_: Anomaly, odd number

**Evidence item**:
One recorded observation about the **Borrower**, with its source.
_Avoid_: Fact, data point

**Owner claim**:
An **Evidence item** whose source is the **Owner**. It can suggest a **Hypothesis** but never supports or contradicts one.
_Avoid_: Management representation, owner evidence

**Independent evidence**:
An **Evidence item** whose source is outside the **Owner**'s control, such as e-invoices, bank statements or a **Buyer**.
_Avoid_: Hard evidence, third-party data

**Hypothesis**:
One possible explanation for a **Red flag**. The **Owner**'s story is one **Hypothesis** among several, never evidence for itself.
_Avoid_: Explanation, theory, story

**Known pattern**:
A **Hypothesis** that is always considered, because it recurs across borrowers or is too dangerous to miss.
_Avoid_: Template, rule

**Verdict**:
The standing of a **Hypothesis** against the evidence: supported, contradicted, or not yet tested, citing the **Evidence items** behind it.
_Avoid_: Score, probability

**Risk rating**:
The overall judgment on the **Borrower**: Low, Watch, or High, with a short reason.
_Avoid_: Risk score, grade

**Next check**:
A specific piece of evidence the **Analyst** should obtain to settle an untested or disputed **Hypothesis**.
_Avoid_: Action item, recommendation

# ITC Reconciliation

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
