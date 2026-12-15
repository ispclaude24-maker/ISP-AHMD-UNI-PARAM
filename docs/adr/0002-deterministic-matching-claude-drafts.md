# Matching, classification and claim/defer are deterministic code; Claude only drafts and prioritises

For the ITC reconciliation, the matching engine classifies every invoice and computes the ITC at risk, claimable and deferred by fixed rules, so the same two files always give the same numbers and the accountant can see exactly why an invoice was deferred. Claude is called only afterwards, to explain each supplier's mismatches, rank which supplier to chase first, and draft the follow-up email. Its drafts must name every invoice they concern, and nothing is sent: each draft needs human approval, and the ITC summary only exports once every draft has been approved or rejected.

## Considered Options

- **Let the agent choose the matching rule and amounts.** Rejected: a wrong amount in a tax filing is worse than a missing email, and model output would drift between runs.
- **Send emails automatically after classification.** Rejected: an email to a supplier is outward-facing and the credit claimed has legal consequences; a person approves anything that leaves the system.
