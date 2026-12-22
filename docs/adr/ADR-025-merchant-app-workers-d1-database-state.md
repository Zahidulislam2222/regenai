# ADR-025 — Merchant app stays on Workers and D1, with database-backed OAuth state

**Status:** Accepted for local development; remote release not done (written 2026-12-11); review triggers confirmed by the owner 2026-12-12
**Supersedes:** the one-time OAuth state and token-storage clauses of ADR-021

## Context

ADR-021 put the merchant app on Cloudflare Workers with D1 and described key-value storage as suitable for one-time OAuth state. A source audit on 2026-09-21 found that a key-value read followed by a delete is not atomic, that access tokens were stored unencrypted, that the review queue did not filter by shop, and that environments shared database identifiers. The storefront has since moved to a Node container (ADR-022), which raised the question of moving the merchant app too.

## Decision

Keep the merchant app on Workers and D1. Moving it would be a persistence migration nobody asked for. Fix the weaknesses in place: OAuth state is a single-use D1 row consumed atomically; sessions are opaque and expire; tokens are encrypted and bound to the shop; every query filters by the authenticated shop; webhooks verify the raw-body signature before parsing and record deliveries idempotently; uninstall revokes tokens and sessions in one atomic batch. Each environment must have its own database and secrets. A separate modern development app replaces the legacy custom app, which cannot carry OAuth or Function extensions.

## Alternatives considered

- Move the app to the Node host with a different database: rejected until the owner approves a migration with restore and parity proof.
- Keep key-value OAuth state: rejected; it cannot guarantee single use.
- Adopt Shopify's managed app libraries for authentication: to be assessed again before release; the custom flow is kept only while its tests cover install, replay, expiry and cross-shop denial.

## Consequences

- Two runtimes remain in the project (Node container and Workers). Shared code must not assume one of them.
- Nothing here is released. The legacy Worker's public URLs are disabled, the new app is an inactive draft, and remote D1 isolation and migrations are blocked on an API token with database access.
- Function thresholds are still compiled into Rust and need one maintained configuration owner before activation.

## Evidence

Local D1 applied six migrations; loopback HTTP checks returned the expected codes for invalid signature, replay, conflict, unauthenticated access and cross-shop requests (dated 2026-10-04 in `docs/BUILD-STATUS.md`). No remote database, install or webhook delivery has been verified.

## Review triggers

Revisit if remote isolation cannot be achieved on the current account, if the owner wants a single runtime, or when Shopify's supported authentication path changes.
