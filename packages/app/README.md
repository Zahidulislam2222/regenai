# Merchant app — `packages/app`

A Shopify merchant app on Cloudflare Workers with its own database, plus checkout rules written in Rust. It runs separately from the storefront and the support assistant.

> **Status: verified on staging, 2026-12-22.** The app was installed on a real test store, opened by a signed-in merchant and uninstalled again; the uninstall removed its key and sessions. It is not offered to other merchants yet: the open points are in the [security model](../../docs/SECURITY-MODEL.md#4-known-gaps-and-release-blockers).

## What it does

| Area | Route / module | Status |
|---|---|---|
| App install — OAuth start | `app/routes/auth.install.tsx` | Verified on staging |
| OAuth callback — shop-domain validation, browser-bound single-use state, HMAC verification, token exchange | `app/routes/auth.callback.tsx` | Verified on staging |
| Product-claim review queue — intended for staff to review product-copy changes before publishing | `app/routes/admin.reviews.tsx`, `app/routes/admin.review-detail.tsx` | List and detail verified for the signed-in shop only; submitting and approving are planned |
| Shopify API helpers | `app/lib/shopify.ts` | Verified on staging |
| App uninstall webhook | `app/routes/webhooks.app-uninstalled.ts` | Verified with Shopify's own message after a real uninstall |
| Privacy webhooks and merchant queue | `app/routes/webhooks.privacy.ts`, `app/routes/admin.privacy.tsx` | Three topics verified on staging with signed messages; Shopify's own message not seen yet |
| Orders | — | Planned |
| Shopify Functions | [`extensions/`](extensions/README.md) | Two rules verified in Shopify's checkout; company prices built |

## Stack

- React Router 7 (framework mode) on Cloudflare Workers via `@cloudflare/vite-plugin`
- Shopify Polaris for the admin UI
- Cloudflare D1 (SQLite) for app data, single-use OAuth state and browser sessions
- Rust → WebAssembly (`wasm32-unknown-unknown`) for Functions

## Data model

Defined in [`migrations/`](migrations/), including six ordered migrations through `0006_privacy_resolution.sql`:

| Table | Purpose |
|---|---|
| `sessions` | Shopify OAuth session records |
| `oauth_tokens` | Per-shop offline access tokens; new writes use shop-bound AES-GCM ciphertext. Legacy plaintext rows require rotation before use. |
| `oauth_states` / `merchant_sessions` | Hashed, expiring browser-bound OAuth states and merchant sessions |
| `clinician_review_queue` | Product-copy changes awaiting review, with status, reviewer and evidence metadata |
| `protocol_tracker` | Future adherence tracking (not used by any route yet) |
| `webhook_deliveries` | Signed delivery IDs and payload digests for idempotency; no raw webhook payloads stored |
| `privacy_requests` | Shop-scoped action queue; email-only contact is encrypted until handled |

Every table carries a `shop` column; every query must filter by the authenticated shop.

## Commands

From `packages/app`:

| Task | Command |
|---|---|
| Local dev (Cloudflare Vite runtime, local D1) | `npm run dev` |
| Merchant-auth focused tests | `npm test` |
| Build | `npm run build` |
| Typecheck | `npm run typecheck` |
| Apply migrations locally | `npm run migrate:local` |
| Function unit tests | `cargo test --workspace` |
| Build one Function to WASM | `cargo build --release --target wasm32-unknown-unknown -p cart-contraindication` |

`npm run deploy` and `npm run migrate:remote` change live Cloudflare resources. Run them only for an approved release and with the environment named, for example `--env staging`.

## Configuration

Worker bindings and non-secret variables live in `wrangler.toml`; typed limits live in `app/lib/merchant-config.ts`. Secrets (`SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_TOKEN_ENC_KEY`) are set with `wrangler secret put`, never committed. Staging has its own Worker, database and secrets; preview has no database and refuses to start work without one. The webhook addresses in the app configuration must be complete, because Shopify adds a short address to the app's start address.
The tracked [`shopify.app.example.toml`](shopify.app.example.toml) documents the required subscriptions and safe placeholder URLs for a fresh clone. The real linked app configuration remains ignored.

## Scaling notes

The Worker platform scales request execution within its documented limits; application storage and dependency quotas still constrain throughput. D1 is single-threaded per database; a durable queue and burst handling remain planned for higher webhook volume. See [SCALABILITY.md](../../docs/SCALABILITY.md).

## Publication boundary

Publishing this repository does not deploy the app, its Functions or database changes. The Workers workflow has to be started by hand and enabled for the repository first.

## Related

[Architecture](../../docs/ARCHITECTURE.md) · [Security model](../../docs/SECURITY-MODEL.md) · [ADR-021 — Workers + D1](../../docs/adr/ADR-021-custom-app-cf-workers-d1.md) · [ADR-008 — Functions over Scripts](../../docs/adr/ADR-008-shopify-functions-over-scripts.md)
