# Milestones and issues


## M1: Data & Synthetic Samples

- [ ] **Generate synthetic purchase register**: Create 3 months of fake purchase data (CSV/Excel) with injected mismatches
- [ ] **Generate synthetic GSTR-2B JSON**: Build matching 2B JSON mirroring portal schema, with deliberate gaps
- [ ] **Define GSTIN validation utility**: Format + checksum validation for GSTINs
- [ ] **Add Tally export sample**: Provide a Tally-style export and document its columns
- [ ] **Document data schemas**: Describe register and 2B fields in docs/schemas.md

## M2: Parser & Matching Engine

- [ ] **Purchase register parser**: Read Excel/CSV into normalized pandas DataFrame
- [ ] **GSTR-2B JSON parser**: Flatten B2B section into DataFrame
- [ ] **Invoice number normalization**: Strip prefixes, zeros, punctuation for comparison
- [ ] **Exact + fuzzy matcher**: GSTIN/invoice/date/amount match with rapidfuzz fallback
- [ ] **Matcher unit tests**: Cover typos, date shifts and rounding cases

## M3: Classification & ITC Risk

- [ ] **Implement 5-way classifier**: Matched, amount mismatch, missing in 2B, missing in books, wrong GSTIN
- [ ] **ITC-at-risk estimator**: Compute credit at risk per classified invoice
- [ ] **Amount tolerance config**: Configurable rounding tolerance for amount matches
- [ ] **Explanation strings**: Rule-based reason text for each flag
- [ ] **Classifier evaluation on synthetic data**: Report precision/recall against injected ground truth

## M4: LLM Agent & Supplier Emails

- [ ] **Set up LangGraph tool-calling agent**: Wire agent with matcher and classifier as tools
- [ ] **Matching-rule selection logic**: Agent picks fallback rule when exact match fails
- [ ] **Supplier email drafting**: Draft follow-up emails per mismatch with tone control
- [ ] **Claim vs defer decision**: Decide which ITC is safe to claim this month
- [ ] **Supplier memory**: Persist repeat-offender suppliers across months

## M5: Dashboard, Report & Demo

- [ ] **Streamlit upload and results page**: Upload both files and view classified invoices
- [ ] **Human approval step**: Approve/reject drafted emails and claim decisions
- [ ] **One-page ITC summary report**: Export PDF/HTML summary for accountant
- [ ] **End-to-end test run**: Run full pipeline on sample data and fix issues
- [ ] **Demo script and final README update**: Prepare demo walkthrough and usage docs
