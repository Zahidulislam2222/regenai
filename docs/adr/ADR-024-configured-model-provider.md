# ADR-024 — Model access through one configured provider endpoint

**Status:** Accepted (written 2026-12-11 to record a decision implemented 2026-10-08); review triggers confirmed by the owner 2026-12-12
**Supersedes:** —

## Context

The assistant needs a language model for recommendations, multilingual replies and image understanding. The owner already had a model-gateway account with a spending cap, and asked that paid use be kept to essential checks. Models, prices and providers change often, so none of them may be fixed in code.

## Decision

The assistant calls one OpenAI-compatible endpoint. The endpoint URL, model name, input and output prices, token limits, timeouts and budgets are settings loaded through `regenai_assistant/config.py`; prompts and the rulebook are maintained content files. The deployed configuration points at the owner's existing gateway account. The assistant keeps its own session, daily and total budgets and never changes the account's cap. A single setting disables model use. Chat requests then fail with an HTTP 503 carrying a maintained offline message, background jobs are marked for connection or input review, and the rest of the application keeps working without calling the model. The key is server-side only.

## Alternatives considered

Not recorded at the time of the decision. The choice followed the existing capped account. A direct provider account or a self-hosted model would each need a new cost, data-handling and quality assessment before adoption.

## Consequences

- Switching model or provider is a configuration change plus a rerun of the evaluations, not a code change.
- Requests pass through a gateway and then a model vendor, so two parties' data terms apply. A written data-handling record (categories sent, retention, training use, regions, subprocessors) is required before real customer data and does not exist yet.
- Quality is unmeasured beyond two authorized checks. A held-out evaluation set with pass thresholds and adversarial cases is open work.
- A model recommendation never grants permission to refund or send; owner approval does.

## Evidence

Two authorized model calls on 2026-10-08 cost $0.010510 in total, matching the service ledger and the provider's usage figure. Configuration regressions check that provider and model literals stay out of business modules.

## Review triggers

Revisit on a price or terms change, a failed evaluation threshold, a data-handling requirement the gateway cannot meet, or a move to real customer data.

## Review 2026-12-12

Triggered by the first paid evaluation (2026-12-11), which missed two thresholds as graded. A second run (case set 2026-12-12.1, $0.151) met every threshold on manual reading once one defect was fixed: the service turned a model refusal into an outage error. Decision: keep the configured provider and model. The owner confirmed the triggers above and chose the shared gateway key; that key has no provider spending limit, so the "capped account" in the context above no longer holds and the service budget ledger is the only cap until the owner sets one.

## Review 2026-12-22

The owner chose Anthropic's own API as the primary provider and the gateway as the secondary, and withdrew the requirement for a spending limit at the provider. Decision: `regenai_assistant/providers.py` holds one small client per provider; the primary uses Anthropic's SDK, and the order is fixed there. Both keys, addresses, models and time limits remain settings.

- The second provider is asked only when the first certainly gave no answer: an error status, or no connection within a short limit. A request that was sent and timed out, a gateway timeout, an unreadable reply and a content refusal are final, because the request may already have been billed or answered.
- One budget reservation and one deadline cover the whole attempt. The service's daily and total budgets are the only spending limit for both providers.
- Provider failures are recorded in the owner's audit trail, not in the visitor's.
- The new path is covered by offline tests only until a paid check is authorised.
