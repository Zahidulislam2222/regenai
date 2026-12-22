# Roadmap

Updated 2026-12-11 (phase order only; the evidence below is dated 2026-10-15 or earlier). Phases are dependency ordered; dates and capacity are not promised. [Build status](BUILD-STATUS.md) owns dated evidence and the [master plan](../PROJECT_PLAN.md) retains task contracts.

## Ten-phase order

Delivery follows ten phases strictly in order; one phase closes before the next starts. Exit gates and rules are in the [master plan](../PROJECT_PLAN.md#ten-phase-serial-delivery-plan--active-2026-12-11).

| # | Phase | Status |
|---|---|---|
| 1 | Shopping journey | Closed |
| 2 | Frontend completeness | Closed |
| 3 | Clean base and project records | Closed 2026-12-11 |
| 4 | Buyer platform: test checkout and customer account | Closed 2026-12-11 |
| 5 | Support assistant completion: refund, reply, evaluations | Closed 2026-12-11 |
| 6 | Merchant platform: remote database, install, webhooks, Functions | Finished 2026-12-22 |
| 7 | Selected commercial features and recommendations | Finished 2026-12-22; the other rows deferred by the owner |
| 8 | Security, privacy and accessibility | Finished 2026-12-22 |
| 9 | Operations, recovery and scale proof | Finished 2026-12-22; the 30-day uptime window starts with the merge |
| 10 | Release and handoff | Released 2026-12-22; pull request 21 waits for its merge |

The two checks carried forward from phases 1 and 2 are done: the independent storefront review in phase 3 and the screen-reader check in phase 8.

The completion audit confirms the project remains unfinished. Current Shopify reads and public desktop/mobile checks pass; Gmail refresh now rejects, and native merchant D1 access still returns 401. An isolated host-local database restore, decryption and ledger drill now passes. The ordinary root test command was repaired with bounded test workers and passes all 184 JavaScript tests. Independent review, off-host recovery and the complete buyer, refund, reply and merchant workflows remain due. Private before/after checkpoints and project-local agent instructions support interruption recovery.

## Current delivery

| Area | Verified now | Next exit gate |
|---|---|---|
| Storefront | Live Shopify catalog and original 3D design, category/search/product/finder/editorial routes, closed-ordering gates | Full buyer account and development-store order journeys; broader manual accessibility |
| Python assistant | Live chat/console, encrypted memory, policies, approvals, handoff and durable jobs; two model checks passed | Real test-store refund plus designated inbox reply, receipt/reconciliation proof, then controlled write activation |
| Shopify support connection | Dedicated installed app, least-privilege scope readback, renewal, repeated reads and restart | Client-specific protected-data permissions and matching/refund proof |
| Gmail | Installed-client offline grant, dedicated label, actual refresh/read, bounded empty-label import and restart | Durable consent strategy, representative ticket import/reply proof, owner-reviewed recurring schedules |
| Merchant app | Local authentication and privacy repairs; older public endpoints disabled | Isolated remote data/secrets, six migrations, install/OAuth, subscriptions and real webhook delivery |
| Functions | Three compiled/inactive draft Functions with local runtime evidence | Eligible store activation and restricted checkout behavior; redesign unsupported discount rules |
| Client handoff | Installation guide, skill/rulebook inputs, setup log and recommendation-only MCP | Actual client-computer installation, owner-led first sessions, policy acceptance and handover |

The implementation role's Loom, hourly rate, availability, NDA and communication assessment are personal deliverables. Software cannot establish them.

## Reliability and capacity milestones

| Phase | Required change | Evidence required to exit |
|---|---|---|
| T0 — establish operations | External monitoring, redacted metrics, backup/restore, credential-expiry handling, scoped incident ownership | Complete 30-day journey SLI window; restore and rollback measurements; current limitations retained |
| T1 — model 10k active users | Validate route/session mix, warm/cold cache and isolated provider workloads; measure single-instance ceilings | Reproducible workload report with latency, errors, dropped work, resources and costs; no tier claim from functional checks |
| Assistant storage migration | Tenant authorization, managed shared database, lease/queue semantics, encryption/key rotation and per-tenant budgets | Cross-tenant negative tests; migration/recovery and idempotency/concurrency proofs; external execution reconciliation |
| T2 — model 100k active users | Independent failure domains, shared storage/cache/queues, bounded admission and autoscaling | Approved staging workload plus host-loss/dependency-outage tests; provider quota agreements |
| T3 — model 1M+ active users | Region/routing/failover design, controlled cache warming, regional data policy and model-capacity procurement | Coordinated workload on named infrastructure; regional failure/restore drills; quota, cost and staffing review |

AI inference concurrency, browsing concurrency and logged-in users are separate workloads. [SCALABILITY.md](SCALABILITY.md) supplies equations and costs; [WORKLOAD-CONTRACT.md](WORKLOAD-CONTRACT.md) supplies test boundaries. No high-volume live-provider testing is authorized by this roadmap.

## Launch controls

Resolve applicable privacy/AI/product/consumer-law decisions, vendor agreements, retention and rights handling. Finish the remaining development-tool advisory review, independent security assessment, accessibility journeys, operational staffing and monitoring. Keep the 99.9% target and 99.0% floor as SLOs until measured; contractual promises require separate business approval.

Future commerce, subscriptions, Markets, messaging providers, server voice/media and other integrations each need a scoped specification, provider-capability check, cost authorization, tests and client privacy review. The earlier feature backlog remains in the master plan; this publication does not mark it complete.
