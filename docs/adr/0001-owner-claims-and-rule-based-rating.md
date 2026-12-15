# Owner claims carry no weight, and the risk rating comes from fixed rules

The failure we are fixing is an analyst who hears the owner's good story and moves on, so the detective agent treats every Evidence item whose source is the Owner as carrying no weight: it can suggest Hypotheses and questions for the call, but can neither support nor contradict any Hypothesis. The Risk rating is then derived from the Verdicts by fixed rules (High if any serious Known pattern is supported; Watch if any serious one is untested or a watch-worthy one is supported; Low only if every serious one is contradicted), not by the model's judgment, so the same evidence always gives the same rating and the analyst can see exactly why.

## Considered Options

- **Let the model weigh owner claims like any other source.** Rejected: this reproduces the analyst's failure inside the agent.
- **Let the model assign the rating.** Rejected: ratings would drift between runs and be hard to defend to a credit committee; the model's job is the reasoning, not the verdict on the loan.
