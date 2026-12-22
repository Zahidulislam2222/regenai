# Architecture

Updated 2026-12-22. RegenAI has three parts that can be released separately: a Shopify-backed storefront, a Python support assistant and a merchant app with checkout rules. Status words are explained in the [documentation index](README.md#status-words); results are in [EVIDENCE.md](EVIDENCE.md).

## Stack and layout

| Area | Choice |
|---|---|
| Runtime | Node 24 (pinned), npm 12; Python 3.12 or later |
| Storefront | Hydrogen 2026.4, React 18, React Router 7, Vite 6, TypeScript, Tailwind 4, Three.js; Node server adapter |
| Assistant | FastAPI, pydantic settings, httpx, SQLite in WAL mode with encrypted payloads |
| Merchant app | React Router on Cloudflare Workers with D1 and six SQL migrations |
| Functions | Rust against the Shopify 2026-01 schema |
| Delivery | Docker Compose, Caddy, Cloudflare, versioned release trees with hash manifests, GitHub Actions |

| Path | Holds |
|---|---|
| `packages/storefront` | Hydrogen application, static design harness, storefront tests |
| `packages/app` | Merchant app, migrations, Function extensions, experimental rules |
| `packages/ui` | Shared component package |
| `services/assistant` | Assistant package, maintained content and prompts, client install kit, tests |
| `deploy/` | Compose, Caddy and container definitions for storefront releases |
| `docs/`, `docs/adr/` | Public documentation and decision records |

## Current application

```mermaid
flowchart LR
  Browser[Customer or owner browser] --> Edge[Cloudflare]
  Edge --> Router[Caddy]
  Router --> Web[Hydrogen Node storefront]
  Router --> Support[Python FastAPI assistant]
  Web --> Catalog[Shopify Storefront API]
  Support --> DB[(SQLite: encrypted payloads and durable jobs)]
  Support --> AI[Claude through Anthropic; OpenRouter as fallback]
  Support --> Inbox[Gmail label-scoped reads]
  Support --> Orders[Shopify support app]
  Claude[Claude client] --> Bridge[Recommendation-only MCP bridge]
  Bridge --> Support
```

| Layer | Current behavior and boundary |
|---|---|
| Frontend | React/Hydrogen, React Router, TypeScript and Three.js; six owned Shopify catalog products and maintained content; same-origin customer chat |
| Routing | Caddy selects the support service for its path and Hydrogen for storefront routes; host ports bind to loopback |
| Assistant API | Public workspace sessions plus distinct owner, operator and recommendation-only MCP access; explicit origin and mutation checks |
| Model requests | Verified context (order, rulebook, catalogue summary, contact route) and untrusted data (ticket text, saved preferences, retrieved web page, pasted emails) are kept apart: verified context in the system message, untrusted data (including a visitor's edited policy text) in one separate user-role message. Server-side policy, not the prompt, decides every action; a reply-only recommendation that claims an action already happened goes to a person. A model refusal is answered with a maintained refusal and not stored. An offline evaluation set with written thresholds runs with the tests, and real-model runs are read in full for refusal and injection cases; data handling by each provider is recorded in [ASSISTANT-DATA-HANDLING.md](ASSISTANT-DATA-HANDLING.md). Live |
| Memory | Encrypted messages/preferences/context; erase controls; structured database identifiers and timestamps remain unencrypted metadata |
| Durable work | Leased jobs with bounded attempts, expiry and quarantine; retention maintenance and owner-scheduled tasks |
| AI | Configured provider URL/model/pricing; reservations and daily/total/session budgets; image analysis, several languages and 26 evaluation questions checked with the real model |
| External integrations | Shopify order reads and token renewal, Gmail label reads, one refund and one reply verified; actions that spend or send are switched off on the live site |
| Human handoff | Internal review state and complete conversation/audit bundle; external staff notification and staffing remain client responsibilities |

The worker is active, but this release does not activate recurring inbox review/import schedules. An empty-label one-shot import passed. Browser voice uses browser services and installed voices; it is not a server media-generation service. HTTPS retrieval is allowlisted and its content is untrusted model context.

## Approval and action boundary

The support app has only the permissions to read and change orders. One refund and one reply were verified end to end on a test order. The Gmail permission is encrypted, limited to reading and sending, and reads one label only. Until Google verifies the app, that permission has to be renewed every seven days, so verification comes before unattended use for a client.

Real actions require owner approval bound to the exact ticket version, reply, recipient, amount and active policy. Execution locks the order, records the refund receipt before replying and holds ambiguous outcomes for reconciliation. Workspace approval changes workspace records only. A model recommendation never grants permission to spend or send.

## Additional project components

| Component | Source and verified state |
|---|---|
| Merchant app | `packages/app`: standalone React Router, Workers and D1 app. **Verified on staging:** its own server, database and secrets, sign-in, encrypted tokens bound to one shop, shop separation, a real installation, a real uninstall and signed privacy requests. |
| Shopify Functions | Three Rust Functions for the 2026-01 schema. The product-combination block and the delivery rule are **verified** in Shopify's checkout. Company prices are **built** and need a Plus store. The discount rule needs a different Shopify API and is not released. |
| Shared UI package | Fifteen Radix/Tailwind components for workspace reuse; four Storybook examples. It is not the source of the storefront's current design tokens. |

## Configuration and trust boundaries

Secrets enter through private runtime environments or encrypted connection records. Frontend and assistant each have a typed configuration boundary; maintained product content and prompts live in data/template files. Examples contain safe values only. Images, ports, database paths, timeouts, budgets, models and API versions are release configuration.

Browser sessions use secure HttpOnly cookies, private responses bypass shared caches, and per-workspace records stay isolated. Assistant containers run as a non-root user with a read-only filesystem; only their durable data mount is writable. Merchant authorization must use the authenticated shop on every query, with webhook HMAC verification before payload processing. External URLs and OAuth grants require provider-specific validation.

## Sources of truth

| Data | Owner | Note |
|---|---|---|
| Products, variants, prices, inventory, orders, checkout, customer accounts | Shopify | The storefront keeps no durable copy; fixtures never replace live data in Shopify mode |
| Cart | Shopify cart, referenced by an HttpOnly cookie | While ordering is closed, cart writes on the live site return 501 and the framework's relay addresses return 404. A restricted cart for test orders runs on a local computer only: it accepts the store's own variants within limits and offers Shopify's checkout link only for such a cart. |
| Customer account | Shopify Customer Account API; tokens in the encrypted session cookie | Verified on staging: orders, addresses, profile and data download are read from Shopify for each request; nothing is stored or cached. |
| Design notes, FAQs, categories, copy, prompts, rulebook | Versioned data and template files | Kept outside business logic |
| Conversations, tickets, policies, approvals, audit, jobs, spend reservations | Assistant SQLite | Payloads encrypted; identifiers and timestamps are plain metadata |
| Shopify and Gmail grants | Encrypted connection records in the assistant database | Gmail permission is renewed every seven days until Google verifies the app |
| Merchant tokens, sessions, OAuth state, webhook deliveries, privacy requests | D1 | Verified on staging |
| Function thresholds and tiers | `packages/app/extensions-shared/rules.json` | Checked and compiled into the Functions when they are built |
| Released artifacts | Local release package | Live must match by hash |

## Critical flows

Storefront read: browser → Cloudflare → Caddy → Hydrogen server rendering → Shopify Storefront API. HTML is private and uncached; hashed assets are immutable. There is no cached fallback during a Shopify outage.

Support action with approval:

```mermaid
sequenceDiagram
  participant U as Customer
  participant A as Assistant API
  participant W as Worker
  participant M as Model provider
  participant O as Owner
  participant S as Shopify or Gmail
  U->>A: Message
  W->>A: Imported mail and scheduled policy checks, without the model
  A->>M: Request within reserved budget, when the owner asks for an AI recommendation
  M-->>A: Recommendation, checked against the policy in code
  A-->>O: Preview: reply, recipient, amount, policy version
  O->>A: Approval bound to that exact ticket version
  A->>S: Execute once (switched off on the live site)
  S-->>A: Receipt
  A-->>U: Reply after the receipt is recorded
  Note over A,S: Uncertain outcomes are held for reconciliation, never retried blindly
```

Merchant app: single-use sign-in state, expiring sessions, encrypted tokens bound to one shop, signature check before anything is read, each message handled once, and an uninstall that removes the key and all sessions. It runs on an isolated staging server and database and was installed on and removed from a Shopify test store.

## Objectives and failure domains

| Objective | Target | Measured |
|---|---|---|
| Availability per journey, rolling 30 days | 99.9%, floor 99.0% | Not measured yet; see [RELIABILITY.md](RELIABILITY.md#8-current-status) |
| Assistant data recovery point | 15 minutes or less | Encrypted copy every 15 minutes; see [RELIABILITY.md](RELIABILITY.md) |
| Assistant data recovery time | 1 hour or less | Database restore measured; see [RELIABILITY.md](RELIABILITY.md). Recovery on a new host not tried |
| Routing and service rollback | 30 minutes or less | See the drill in [RELIABILITY.md](RELIABILITY.md) |
| Capacity | Defined in the [workload contract](WORKLOAD-CONTRACT.md) | Local smoke run only; no capacity measurement |

One host carries the storefront, the assistant and the assistant's database, so a host failure stops all three. An encrypted copy of the assistant's database is pulled to another computer once a day. Other failure domains are Cloudflare, Shopify, the model provider and Gmail. The storefront and assistant run in separate containers behind path routing so that one can fail without the other; that isolation has no recorded failure test.

## Data store status

| Requirement | Merchant D1 | Assistant SQLite |
|---|---|---|
| Versioned migrations | Six migrations applied locally and on staging | Schema version with a tested upgrade from the release of 2026-12-12 |
| Constraints and concurrency | Atomic revocation, replay and cross-shop denial tested locally | Ledger, lease and overwrite regressions pass; a locked or full database is tested for each step of a live action |
| Environment isolation | Staging has its own Worker, database and secrets | One production file; tests use invented data |
| Backup and restore | Export restored and time travel used on staging, 2026-12-22 | Scheduled encrypted copies, off-host copy and a restore that repeats erasures |
| Monitoring | Planned with central metrics | Worker and backup age in the health address, asked by the outside check |

## Assistant controls

Built: AI label in the interface, a contact route to a person, internal handoff state, a switch that disables model use, session, daily and total budgets, two configured providers with prices, retrieved text kept apart as untrusted, approvals bound to exact action details, an owner step to close a held action, a held-out evaluation set with pass thresholds and injection cases, and a [provider data-handling record](ASSISTANT-DATA-HANDLING.md). Open: the client decisions listed in [PRODUCTION-APPLICABILITY.md](PRODUCTION-APPLICABILITY.md).

## Decision records

Current decisions are recorded in [adr/](adr/):

| Record | Decision |
|---|---|
| [ADR-022](adr/ADR-022-node-self-hosting-on-existing-host.md) | Hydrogen runs as a Node container on the existing host; replaces the Oxygen and Workers hosting choices in ADR-004 and ADR-011 |
| [ADR-023](adr/ADR-023-python-assistant-with-sqlite.md) | The support assistant is a separate Python service with one SQLite database |
| [ADR-024](adr/ADR-024-configured-model-provider.md) | Model access goes through configured providers, Anthropic first and OpenRouter as backup, with service-side budgets |
| [ADR-025](adr/ADR-025-merchant-app-workers-d1-database-state.md) | The merchant app stays on Workers and D1 with database-backed OAuth state; replaces parts of ADR-021 |

Each record states its review triggers. Planned triggers: move the assistant to a server database when a second instance, a second tenant or measured write contention appears; add an independent host before real customer data or after a host-level availability breach; add public edge caching only on measured origin load.

## Deployment and future growth

Two immutable service images run on one existing host. Release manifests prove uploaded source, image/runtime artifacts, private environment and routing parity. Historical static storefront artifacts are retained. Local source is authoritative; live-ahead drift must be reconciled before deployment.

The [capacity plan](SCALABILITY.md) proposes independent storefront hosts, distributed assistant storage, tenant-aware authorization, durable shared queues, provider admission control and eventually multi-region recovery. Those changes require implementation and workload evidence. Today each client gets a separate installation; the shared service for many clients and very high traffic is stages 3 and 4 of the [roadmap](ROADMAP.md).

[Release](RELEASE.md) · [Reliability](RELIABILITY.md) · [Security](SECURITY-MODEL.md) · [Privacy](PRIVACY.md) · [Architecture decisions](adr/)
