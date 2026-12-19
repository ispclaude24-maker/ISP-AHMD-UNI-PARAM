# LedgerLens report: fake_invoices

## 1. What looks odd

| Month | ITC claimed (3B) | ITC in 2B | Gap | Gap % | Credit / output tax |
|---|---|---|---|---|---|
| 2025-10 | 405,000 | 398,000 | 7,000 | 2% | 82% |
| 2025-11 | 418,000 | 410,000 | 8,000 | 2% | 83% |
| 2025-12 | 520,000 | 425,000 | 95,000 | 22% | 93% |
| 2026-01 | 640,000 | 432,000 | 208,000 | 48% | 96% |
| 2026-02 | 730,000 | 438,000 | 292,000 | 67% | 96% |
| 2026-03 | 855,000 | 441,000 | 414,000 | 94% | 97% |

Gap across the period: 40%.

- Credit claimed in GSTR-3B exceeded what GSTR-2B backs by more than 10% in 4 month(s): 2025-12, 2026-01, 2026-02, 2026-03. Worst: 2026-03, unbacked 94% (Rs 414,000).
- Across the period, credit claimed exceeded what GSTR-2B backs by 40% (limit 5%).
- Credit claimed covered more than 90% of output tax for 4 months in a row (2025-12 to 2026-03), so almost no GST was paid in cash.
- The matching engine found Rs 414,000 of the Rs 855,000 credit in the books (48%) not backed by GSTR-2B (limit 10%).

## 2. Explanations tested

| Explanation | Severity | Verdict | Evidence | Reasoning |
|---|---|---|---|---|
| Blocked or ineligible credit | serious | Not yet tested | - | Nothing in the evidence describes what the invoices were for. The invoices are not in GSTR-2B at all, which points away from this pattern, but it has not been tested directly. |
| Fake invoices | serious | **Supported** | E2, E3, E4, M2, M3, M4 | Every expectation is met by independent evidence: both suppliers registered in September 2025 and were cancelled in January 2026 (E2); no e-way bills for goods over Rs 50,000 (E3); no bank payments in six months (E4); and their 4 invoices make up all Rs 414,000 of unbacked credit (M2 to M4). |
| Circular trading | serious | Not yet tested | - | Purchases and output tax both rose sharply, which is consistent with inflated turnover, but there is no evidence about who the borrower sells to or about related parties. |
| Clerical error | watch | Contradicted | M2, M3, M4 | The matching engine found no near-match in GSTR-2B for the 4 invoices; all of the unbacked credit sits with two specific suppliers (M3, M4) and rises every month, which is not the shape of a typo. |
| Supplier not filing | watch | Contradicted | E3, E4 | This pattern needs real purchases from real suppliers. No e-way bills exist for invoices above Rs 50,000 (E3) and no payments to either supplier appear in six months of bank statements (E4). |
| Timing gap | benign | Contradicted | E2, M2 | Both suppliers' registrations were cancelled in January 2026 (E2), so they cannot file late returns that would bring these invoices into a later GSTR-2B. The unbacked credit grew every month to Rs 414,000 (M2) instead of catching up. E1 and E5 claim late filing, but they are statements and cannot support it. |

**What each explanation predicts**

- **Timing gap**: The missing invoices appear in a later month's GSTR-2B.; The suppliers are active GST registrants that file, only late.; The gap is temporary and does not grow month after month.
- **Clerical error**: The missing invoices match 2B entries under a slightly different GSTIN or invoice number.; The difference is small or one-off, not concentrated in two new suppliers.
- **Supplier not filing**: Real goods moved: e-way bills exist for consignments over Rs 50,000.; The borrower paid the suppliers through the bank.; The suppliers are registered but missing returns.
- **Blocked or ineligible credit**: The invoices are for items blocked under section 17(5), or unpaid after 180 days.; The invoices themselves appear in GSTR-2B but were wrongly claimed.
- **Fake invoices**: The suppliers are new or short-lived registrations, often later cancelled.; No e-way bills for goods that would need them.; No bank payments to the suppliers.; The invoices are missing from GSTR-2B.
- **Circular trading**: Sales go back to the same suppliers or their related parties.; Money moves in a loop between related accounts.; Turnover rises with little real margin.

**Evidence**

| ID | Source | Origin | Finding |
|---|---|---|---|
| E1 | borrower's email | Statement: The borrower's own explanation in an email. | The owner says the two new suppliers just filed late and their invoices will appear in GSTR-2B next month. |
| E2 | GST portal registration search | Independent: GST portal registration records, outside the borrower's control. | Shree Ganesh Traders (24GGGPG7777G1Z3) and Om Sai Enterprises (24HHHPH8888H1Z4) both registered in September 2025. Both registrations were cancelled in January 2026. |
| E3 | e-way bill portal | Independent: E-way bill portal records. | No e-way bills were generated for any invoice from Shree Ganesh Traders or Om Sai Enterprises. Each of those invoices is for goods worth more than Rs 50000. |
| E4 | bank statements | Independent: The borrower's bank statements, produced by the bank. | No payments to Shree Ganesh Traders or Om Sai Enterprises appear in the borrower's bank statements from October 2025 to March 2026. |
| E5 | supplier's letter | Statement: A letter written by the supplier about its own filing. | Om Sai Enterprises writes that it filed every invoice on time. |
| M1 | Matching engine (purchase register vs GSTR-2B) | Independent: Matching engine result from the purchase register and GSTR-2B. | 7 invoices compared; 3 matched. |
| M2 | Matching engine (purchase register vs GSTR-2B) | Independent: Matching engine result from the purchase register and GSTR-2B. | Missing in 2B: 4 invoice(s), Rs 414,000 of credit in the books not backed by GSTR-2B (SG-14, SG-15, OS-221, OS-222). |
| M3 | Matching engine (purchase register vs GSTR-2B) | Independent: Matching engine result from the purchase register and GSTR-2B. | Supplier Shree Ganesh Traders (24GGGPG7777G1Z3) is behind 65% of the unbacked credit: Rs 270,000 across 2 invoice(s). |
| M4 | Matching engine (purchase register vs GSTR-2B) | Independent: Matching engine result from the purchase register and GSTR-2B. | Supplier Om Sai Enterprises (24HHHPH8888H1Z4) is behind 35% of the unbacked credit: Rs 144,000 across 2 invoice(s). |

## 3. Risk rating

**High**: Serious explanation supported by independent evidence: Fake invoices.

## 4. Next checks

1. Get the reason and date for the cancellation of both supplier GSTINs from the GST portal, and whether the cancellation was suo motu by the department. _Settles: fake_invoices, timing_gap._ A department-initiated cancellation of both suppliers within four months of registration would close the timing-gap story.
2. Ask the borrower for proof of payment to Shree Ganesh Traders and Om Sai Enterprises, and check it against the bank statements. _Settles: fake_invoices, supplier_not_filing._ Real purchases are paid for; no payment is the strongest sign of invoices without goods.
3. Pull the borrower's GSTR-1 and match its largest customers against related parties of the two suppliers. _Settles: circular_trading._ Circular trading only shows up on the sales side.
4. Obtain the four invoices (SG-14, SG-15, OS-221, OS-222) with transport documents and goods-received notes. _Settles: fake_invoices, ineligible_credit._ Shows what was supposedly bought and whether anything was delivered.

## 5. Questions to ask

**Borrower**

1. How and on which dates did you pay Shree Ganesh Traders and Om Sai Enterprises? Please share the bank transaction references.
2. Which vehicle or transporter delivered the goods on invoices SG-14 and OS-221, and where are the e-way bills?

**Om Sai Enterprises**

1. Your GST registration was cancelled in January 2026. Under which GSTIN did you file the November to March invoices to this borrower?

**Shree Ganesh Traders**

1. Please send the GSTR-1 acknowledgement numbers for invoices SG-14 and SG-15.
