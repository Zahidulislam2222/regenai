# Use of AI coding tools

Updated 2026-12-22. AI tools help to write code, tests and documents for this project. Zahidul Islam owns the design, the decisions and the result.

| Step | Rule |
|---|---|
| Before | The task has written acceptance criteria. Current official documentation is read instead of relying on what a model remembers |
| During | Small changes on a branch. No secrets, customer data or private files are given to a tool that does not need them |
| Check | Tests, types, lint, build, secret scan and security scan run on every change |
| Review | A second review in a fresh session, which did not write the change, looks for faults. Blocking findings are fixed first |
| Release | Deployment, spending, live refunds, outgoing email and merging need the owner's decision |
| After | Mistakes that slipped through are listed in the [defect log](../DEFECT-LOG.md) with the check that was added |

## What the tools may not do

- Approve their own work, switch off a security check or hide a failed test.
- Spend money, send messages or publish without the owner's decision.
- Describe a plan as finished, or a target as a measured result.

## Limits

A review by an AI tool is not a review by an independent person or company. An outside security test and legal review are listed as open in [ROADMAP.md](ROADMAP.md#1-open-the-store).

AI inside the product, the support assistant, has its own rules: [ASSISTANT-SPEC.md](ASSISTANT-SPEC.md), [ASSISTANT-DATA-HANDLING.md](ASSISTANT-DATA-HANDLING.md).
