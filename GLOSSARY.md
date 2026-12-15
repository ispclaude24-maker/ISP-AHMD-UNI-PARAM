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
