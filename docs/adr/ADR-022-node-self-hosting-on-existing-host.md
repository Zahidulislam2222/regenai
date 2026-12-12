# ADR-022 — Hydrogen storefront runs as a Node container on the existing host

**Status:** Accepted (written 2026-12-11 to record a decision implemented 2026-10-03); review triggers confirmed by the owner 2026-12-12
**Supersedes:** the hosting clauses of ADR-004 and ADR-011

## Context

ADR-004 chose Oxygen and ADR-011 moved the storefront to Cloudflare Workers when Oxygen was unavailable on the development store. On 2026-09-21 the owner asked for the storefront to run on an existing server behind the existing Cloudflare-managed domain, with no new paid hosting. Shopify documents self-hosting Hydrogen, with a compatibility warning for newer releases, so the installed version had to be proven rather than assumed.

## Decision

Serve Hydrogen through a Node server adapter (`packages/storefront/server.node.ts`) in a non-root, read-only container bound to a loopback port. Caddy terminates origin TLS and routes by host and path; Cloudflare provides DNS and proxying. Releases are versioned trees with hash manifests; the previous release is kept as the rollback target. `server.ts` is the request handler in both runtimes: the build turns it into `dist/server/index.js`, which the Node adapter loads and wraps. It is live code, not a leftover Worker entry.

`server.ts` refuses Hydrogen's built-in Shopify relay paths (`/api/<version>/graphql.json` and `/api/mcp`) before the Hydrogen handler runs, because the handler would otherwise forward them to Shopify ahead of every application route, including the closed-cart guard. Shopify analytics consent needs the Storefront API path on the same origin. Turning analytics on therefore requires a new decision record that weighs reopening that path against the ordering state; it is not a configuration flag.

## Alternatives considered

- Oxygen: not available to this store (ADR-011).
- Cloudflare Workers: worked, but the owner wanted the existing host and a single place for the storefront and later services.
- A new managed host: rejected because it adds cost without a measured need.

## Consequences

- One host is one failure domain for the storefront. Container restart is not redundancy.
- The adapter owns request headers, streaming, cache keys, background work and shutdown, which the Workers runtime used to provide; these need their own tests when Hydrogen is upgraded.
- HTML is served private and uncached; only hashed assets are immutable. Edge caching of public pages is not in use.
- Deployment follows local-first rules: drift check before, hash parity after.

## Evidence

Release parity and public browser checks are dated in `docs/BUILD-STATUS.md` (latest 2026-10-15). A live rollback drill has not been run.

## Review triggers

Revisit when the availability floor is breached for host-level reasons, before real customer data or orders, when measured origin load requires edge caching or more instances, or when a Hydrogen upgrade changes the server contract.
