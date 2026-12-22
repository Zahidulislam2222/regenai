# ADR-006 — Several AI coding tools with fixed roles

**Status:** Superseded in practice; current rules are in [AI_GOVERNANCE.md](../AI_GOVERNANCE.md)  **Date:** 2026-04-20, revised 2026-12-22

## Context

Different AI coding tools are good at different tasks. Without rules, several tools changing the same code would make the project inconsistent and hard to review.

## Decision

Each tool gets one fixed role, and one tool coordinates the work. Every result passes the same checks and a review before it is merged.

## Alternatives rejected

- **One tool for everything:** simpler, but its blind spots are never questioned.
- **Many tools without rules:** patterns drift apart and nobody can say who changed what.

## Consequences

- A second tool or a fresh session can review work it did not write.
- More coordination is needed. Small changes with one topic each keep that manageable.
- The roles can be reduced at any time without touching the product.
