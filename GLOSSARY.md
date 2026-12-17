# LedgerLens

A lender-side detective that helps a credit analyst find out why a borrower's GST input tax credit looks odd, before the analyst hears a reassuring story and moves on.

## People and businesses

**Borrower**:
The MSME that holds the loan and whose GST input tax credit is being examined.
_Avoid_: Company, client, account

**Supplier**:
A business that sells to the **Borrower** and files the invoices behind its input tax credit.
_Avoid_: Vendor, party

**Analyst**:
The lender's credit analyst who reads the report and decides what to do next.
_Avoid_: User, reviewer

## GST records

**GSTR-3B**:
The **Borrower**'s monthly return, in which it claims input tax credit against the tax it owes.
_Avoid_: Return, 3B file

**GSTR-2B**:
The auto-drafted statement on the GST portal of input tax credit available to the **Borrower**, built from what its **Suppliers** filed.
_Avoid_: 2B file, portal data

**Purchase register**:
The **Borrower**'s own record of **Supplier** invoices, from Excel, CSV or Tally.
_Avoid_: Books export, ledger

**ITC gap**:
Input tax credit claimed in **GSTR-3B** that **GSTR-2B** does not back.
_Avoid_: Excess ITC, mismatch

**Match result**:
The outcome of matching one invoice across the **Purchase register** and **GSTR-2B**: matched, amount mismatch, missing in 2B, missing in books, or wrong GSTIN.
_Avoid_: Finding, exception

## Investigation

**Red flag**:
A movement in the **Borrower**'s GST figures that needs explaining.
_Avoid_: Anomaly, odd number

**Evidence item**:
One recorded observation about the **Borrower**, with its source.
_Avoid_: Fact, data point

**Statement**:
An **Evidence item** said, written or explained by the **Borrower** or one of its **Suppliers**. It can suggest a **Hypothesis** but never supports or contradicts one.
_Avoid_: Claim, explanation, assurance

**Independent evidence**:
An **Evidence item** from a source outside the control of the **Borrower** and its **Suppliers**, such as the GST portal, e-way bills or bank statements.
_Avoid_: Hard evidence, third-party data

**Hypothesis**:
One possible explanation for a **Red flag**. What the **Borrower** or a **Supplier** says happened is one **Hypothesis** among several.
_Avoid_: Theory, story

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
