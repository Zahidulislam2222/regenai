# RegenAI project plan

Updated 2026-12-22. This page holds the phases, the acceptance rules and the scope. Results are in [BUILD-STATUS.md](docs/BUILD-STATUS.md), future work in the [roadmap](docs/ROADMAP.md). The earlier, detailed task contracts are kept in the [repository history](https://github.com/Zahidulislam2222/regenai/blob/4c80533/PROJECT_PLAN.md); code comments and decision records that name a section refer to that version.

## The ten phases

The phases were worked in this order and all ten are finished. Phases 1 and 2 were closed by the owner's decision; their open checks, the storefront review and the screen reader, were done in phases 3 and 8. One item of phase 9 stays open: the 30-day uptime measurement.

| # | Phase | What had to be proven | Finished |
|---|---|---|---|
| 1 | Shopping journey | Browse, search, categories, comparison, product pages and cart screen work on desktop and phone | 2026-12-11 |
| 2 | Frontend completeness | Help, contact and policy pages, motion, search metadata and automatic accessibility checks | 2026-12-11 |
| 3 | Clean base | Reviewed commits, current documents, decision records that match the system | 2026-12-11 |
| 4 | Buyer platform | A test order through Shopify's checkout; sign-in, orders and sign-out on staging | 2026-12-11 |
| 5 | Support assistant | One refund and one reply from one approval; offline and real-model evaluation; route to a person | 2026-12-12 |
| 6 | Merchant platform | Own staging server and database; shop separation; real install and uninstall; checkout rules in a real checkout | 2026-12-22 |
| 7 | Selected features | Account addresses, profile, data download, gift note; recommendations by maintained rules | 2026-12-22 |
| 8 | Security, privacy, accessibility | No known advisory in runtime packages; privacy inventory; screen-reader journey | 2026-12-22 |
| 9 | Operations and recovery | Alert received by email, backup outside the server, rollback on the live site, local load test | 2026-12-22 |
| 10 | Release and handover | Live files equal the reviewed package; evidence index; a fresh reader sets the project up from its documents | 2026-12-22 |

Two things need time or people outside the project and are not claimed: 30 days of measured uptime, which start with the first scheduled check, and the legal review.

## Scope

| Area | In this release | Later, chosen per client |
|---|---|---|
| Store | Catalog, search, finder, comparison, content pages, account pages on staging | Open ordering, markets and languages, subscriptions, company sales |
| Assistant | Chat, policies, approvals, audit, Shopify and Gmail | Further inboxes, permanent email access, shared service for many clients |
| Merchant app | Install, tokens, privacy requests, two verified checkout rules | Company prices on Shopify Plus, discount rule, checkout extensions |
| Recommendations | Maintained rules without health data | AI ranking, vector search, reporting |
| Growth | Design and small local proof | 10k, 100k and 1M+ with measured tests |

## What "finished" means

A task is finished only when all of these are true:

1. Its acceptance criteria were written first.
2. Tests, types, lint, build and security scans pass.
3. The real flow was tried in a browser, over HTTP or in the command line.
4. Somebody or something that did not write the change reviewed it.
5. The evidence, its date and its limits are recorded.

An open point is written down with its consequence. It is never counted as passed.

## Targets

| Target | Value | Owner document |
|---|---|---|
| Uptime per 30 days | 99.9%, never below 99.0% | [RELIABILITY.md](docs/RELIABILITY.md) |
| Rollback | 30 minutes at most; 45 seconds measured | [RELIABILITY.md](docs/RELIABILITY.md) |
| Loss of assistant data | 15 minutes at most; 24 hours if the whole server is lost | [RELIABILITY.md](docs/RELIABILITY.md) |
| Accessibility | WCAG 2.2 AA | [ACCESSIBILITY.md](docs/ACCESSIBILITY.md) |
| Growth | 10k, 100k, 1M+ people active at once | [SCALABILITY.md](docs/SCALABILITY.md) |
| Known advisories in runtime packages | 0 | [SECURITY-MODEL.md](docs/SECURITY-MODEL.md) |

## Load tests

Local runs may use at most 5 virtual users, 2 request starts per second, 60 seconds and 120 requests. Raising these limits, or testing any shared or outside server, needs the owner's decision, the provider's agreement, a cost limit and a stop rule. Shopify, Cloudflare and shared servers are never flooded.

## Cost and release rules

- Paid services, live refunds, outgoing email and opening the store each need the owner's explicit decision.
- `main` is protected: changes come through a pull request with automatic checks.
- Live files are compared with the package before and after every release. The previous release stays ready.
