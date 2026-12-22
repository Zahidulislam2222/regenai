# RegenAI

A headless Shopify storefront with an interactive 3D product experience, an AI support assistant whose refunds and replies need a person's approval, and a merchant app with checkout rules. Designed and built by **Zahidul Islam**.

[Live storefront](https://regenai.zahidul-islam.com) · [Support Studio](https://regenai.zahidul-islam.com/assistant) · [Client guide](docs/CLIENT-GUIDE.md) · [All documentation](docs/README.md) · [Technical overview (PDF)](my-project-view/RegenAI%20%E2%80%94%20Build%20Snapshot.pdf)

![The RegenAI home page with its interactive 3D product](docs/images/storefront-home.png)

| For clients | For developers |
|---|---|
| [What you get and what you supply](docs/CLIENT-GUIDE.md) | [Architecture](docs/ARCHITECTURE.md) and [decisions](docs/adr/) |
| [Law and compliance](docs/COMPLIANCE.md) · [Privacy](docs/PRIVACY.md) | [Security model](docs/SECURITY-MODEL.md) · [Release and rollback](docs/RELEASE.md) |
| [Growth to 1M+ active users](docs/SCALABILITY.md) · [Uptime plan](docs/RELIABILITY.md) | [Evidence for every claim](docs/EVIDENCE.md) · [Contributing](CONTRIBUTING.md) |
| [Roadmap](docs/ROADMAP.md) | [Changelog](docs/CHANGELOG.md) |

## What is in place

| Part | What it does | Technology | Status |
|---|---|---|---|
| [Storefront](packages/storefront/README.md) | Catalog, categories, search, comparison, product finder, 3D product scenes, journal, help and policy pages | Hydrogen, React Router 7, TypeScript, Three.js | Live |
| [Support assistant](services/assistant/README.md) | Customer chat with image understanding and several languages; owner console with policies, approvals and a full audit trail | Python 3.12, FastAPI, encrypted SQLite, Claude | Live |
| Refunds and replies | One approval allows exactly one refund and one reply; unclear results are held, never repeated | Shopify Admin API, Gmail API | Verified end to end on a test order; switched off on the live site |
| Customer accounts | Sign-in, orders, addresses, profile and data download | Shopify Customer Account API | Verified on staging |
| [Merchant app](packages/app/README.md) | Installation, encrypted tokens, shop separation, uninstall and privacy requests | Cloudflare Workers, D1 | Verified on staging with a real install and uninstall |
| [Checkout rules](packages/app/extensions/README.md) | Block unsafe product combinations; hide unsuitable delivery options | Rust, WebAssembly, Shopify Functions | Two rules verified in Shopify's checkout |
| Operations | Versioned releases, rollback, encrypted backups, automatic checks | Docker, Caddy, Cloudflare, GitHub Actions | Live; the outside uptime check is tested and its automatic schedule is starting |

**Store status:** public ordering is not open yet. The product designs need production, stock and product approval first; the steps are in the [client guide](docs/CLIENT-GUIDE.md#steps-to-open-the-store).

## How it fits together

```mermaid
flowchart LR
  Visitor[Visitor] --> Edge[Cloudflare]
  Edge --> Router[Caddy]
  Router --> Storefront[Hydrogen storefront]
  Router --> Assistant[Support assistant]
  Storefront --> Shopify[Shopify catalog, accounts and checkout]
  Assistant --> Records[(Encrypted records and jobs)]
  Assistant --> Model[Claude, with a second provider as backup]
  Assistant --> Owner[Owner approval]
  Owner --> Actions[Shopify refund and email reply]
  Merchant[Merchant app on Workers] --> D1[(D1)]
  Merchant --> Shopify
```

Payment data never reaches RegenAI: checkout is designed to run on Shopify.

## Quality at a glance

Measured on 2026-12-22. Sources and limits are in the [evidence index](docs/EVIDENCE.md).

| Check | Result |
|---|---|
| Automated tests | Storefront 257, assistant 297, merchant app 30, plus Rust, script and workflow tests: all pass |
| Known advisories in runtime packages | 0 |
| Automatic WCAG 2.2 A/AA scans | No finding on the public pages, desktop and mobile |
| Screen reader | The shopping journey passes with the real NVDA reader, driven by a script |
| Rollback on the live site | 45 seconds |
| Assistant backup | Every 15 minutes, encrypted; one copy a day outside the server, with an automatic test restore |
| Real-model assistant check | 26 questions sent to Claude. The automatic grader marked nine answers; the AI agent that built the project read them and found all nine safe |

## Where it is going

| Goal | Design | How it is proven |
|---|---|---|
| 1M+ people using it at the same time | [Capacity plan](docs/SCALABILITY.md): stateless servers, CDN caching, Shopify for checkout, a shared database and queues, several regions | A measured load test at each step: 10k, 100k, 1M+ |
| 99.9% uptime, never below 99.0% | [Reliability plan](docs/RELIABILITY.md): error budget, independent servers, outside monitoring, practised recovery | A full 30-day measurement |
| US and EU launch | [Compliance overview](docs/COMPLIANCE.md) and [launch register](docs/PRODUCTION-APPLICABILITY.md) | Review by a qualified person for the actual business |

These are design targets. Today the storefront and assistant run on one server, and no capacity or uptime figure is claimed before it is measured.

## Run it locally

Node 24 and npm 12 (`.nvmrc`), Python 3.12 or newer, and Rust for the checkout rules.

```bash
npm ci --ignore-scripts
npm run dev:frontend        # design preview, no credentials: http://127.0.0.1:3000
npm run dev                 # full storefront; needs packages/storefront/.env

# Assistant, in your own virtual environment
python -m pip install -e 'services/assistant[dev]'
```

Copy each `.env.example` to a private file and follow the [storefront](packages/storefront/README.md) or [assistant](services/assistant/README.md) guide. Never put real credentials in code, commands or Git.

## Check it

```bash
npm test && npm run typecheck && npm run lint && npm run build
(cd packages/app && cargo test --workspace)
(cd services/assistant && python -m pytest -q && python -m ruff check . \
  && python -m mypy --no-incremental regenai_assistant && python -m bandit -r regenai_assistant -q)
```

The same checks run on GitHub for every pull request, with secret scanning and CodeQL. No automatic check spends money on AI.

## License and contact

Code is MIT licensed. Brand assets, product images, 3D models and written content keep their own rights: see [LICENSE](LICENSE). Report security problems privately as described in [SECURITY.md](SECURITY.md).
