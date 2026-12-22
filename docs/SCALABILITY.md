# Scalability and capacity plan — 10k to 1M+ concurrent users

Updated 2026-12-22. Related: [ARCHITECTURE.md](ARCHITECTURE.md), [RELIABILITY.md](RELIABILITY.md), [WORKLOAD-CONTRACT.md](WORKLOAD-CONTRACT.md), [ROADMAP.md](ROADMAP.md).

> **Status: a designed path, not a measured capacity.** This document shows how RegenAI grows to more than 1,000,000 people active at the same time, what each step needs and how it is proven. Provider limits were checked in the official documentation on 2026-12-22 and are marked *verified*. Everything else is a planning assumption. A capacity is claimed only after a measured test (§8).

**In short**

| Question | Answer |
|---|---|
| Who carries the heaviest work? | Shopify runs checkout, payment, orders and stock. In the design Cloudflare answers most page requests from its cache; today it caches static files, not pages |
| What does RegenAI scale itself? | Storefront servers without memory of their own, and the assistant with its database |
| What decides the cost and size? | The share of requests answered by the CDN: at 1M people, 99% cached means about 2,000 requests per second for our servers instead of 33,000 |
| How many steps? | Four: today, 10k, 100k, 1M+. Each adds infrastructure and is tested before the next |
| Where are we today? | First step: one server. The largest measured load is small and local (§9) |

## 1. What "1M concurrent users" means here

Capacity claims are meaningless without a definition. RegenAI uses:

| Term | Definition |
|---|---|
| **Active session** | One shopper journey in progress (browsing, cart, checkout). Not a monthly visitor, not an open tab. |
| **Edge request rate** | Application requests per second arriving at the CDN (Cloudflare). Static assets counted separately. |
| **Origin request rate** | Requests per second that miss the CDN and reach RegenAI's storefront servers. |
| **Checkout creations** | Carts converted to Shopify checkouts per second. Handled by Shopify, not RegenAI servers. |

## 2. Why this architecture scales

![In the design about 6 of every 100 page requests reach RegenAI's own servers; the other 94 are answered from Cloudflare's cache.](images/growth-cache.png)

The design deliberately pushes the hardest parts of commerce onto platforms that already operate at very large scale, and keeps RegenAI's own servers stateless.

| Layer | Who runs it | Scaling property |
|---|---|---|
| Checkout, payments, orders, inventory | Shopify | Shopify operates the commerce system of record. Its aggregate traffic history does not establish capacity or allocated quotas for this application. |
| Storefront API (catalog, cart) | Shopify | *Verified provider limit:* "requests from real buyers aren't subject to a fixed request-per-minute limit"; a separate checkout-creation throttle applies; bot traffic is limited ([Storefront API](https://shopify.dev/docs/api/storefront)). |
| Shopify Functions (pricing, validation, delivery) | Shopify | Execute inside Shopify's checkout; *verified limits:* 11 million instructions, 256 KiB program, 128 kB input per run for carts up to 200 lines. Custom apps with Functions need a Plus store ([Function limits](https://shopify.dev/docs/api/functions/latest)). No RegenAI server involved. |
| CDN, TLS, DDoS absorption | Cloudflare | Global anycast network in front of the origin. |
| Merchant app | Cloudflare Workers | *Verified:* no general limit on requests per second; the Free plan stops at 100,000 requests a day, the Paid plan has no daily limit ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)). |
| Storefront rendering (Hydrogen SSR) | RegenAI | **The part RegenAI must scale itself.** Stateless containers behind a load balancer, protected by CDN caching. |

## 3. Capacity model

For `U` active sessions, each making `r` application requests per second, with a dynamic (uncacheable) share `d` and a CDN hit ratio `h` on cacheable pages:

```
edge_rps   = U × r
origin_rps = U × r × [ d + (1 − d) × (1 − h) ]
```

**Planning assumptions** (to be replaced by measured values from [WORKLOAD-CONTRACT.md](WORKLOAD-CONTRACT.md)): one application request every 30 seconds per session (`r = 1/30`), 5% dynamic traffic (`d = 0.05`: cart, account, personalised), 99% CDN hit ratio on public pages (`h = 0.99`), 2× burst factor, and 1% of active sessions starting checkout within any 10-minute window.

| Tier | Active sessions | Edge rps | Origin rps (warm cache) | Origin rps (2× burst) | Cold cache (no burst) | Cold cache + 2× burst | Checkout creations/s (to Shopify) |
|---|---:|---:|---:|---:|---:|---:|---:|
| T1 | 10,000 | 333 | 20 | 40 | 333 | 667 | 0.2 |
| T2 | 100,000 | 3,333 | 198 | 397 | 3,333 | 6,667 | 1.7 |
| T3 | 1,000,000 | 33,333 | 1,983 | 3,967 | 33,333 | 66,667 | 16.7 |

What the table shows:

1. **The CDN hit ratio is the single most important variable.** At 1M sessions, a 99% hit ratio means the origin sees ~2,000 rps; a cold cache means ~33,000 rps (~67,000 during a 2× burst) — a 17× difference. Cache design, warm-up and stampede protection are therefore first-class engineering work (§5).
2. **Checkout volume is small relative to browsing** and is processed by Shopify.
3. **Origin sizing comes from measurement, not guesswork.** If one storefront instance sustains `P` requests/second at the latency target (measured in §8), the required count is `ceil(origin_burst_rps ÷ P) + spare capacity`, spread across at least two failure domains. As a calculation example: with `P = 150`, step T3 needs 27 instances plus spares. The real `P` is unknown until it is tested.

## 4. Bottlenecks by layer and how each is removed

| Layer | Limit or risk | Mitigation in the design |
|---|---|---|
| CDN miss storm (deploy, purge, new product drop) | Origin load jumps toward the cold-cache column | Stale-while-revalidate at the edge, request coalescing, staged purges, pre-warming of top pages before launches |
| Storefront SSR CPU | Per-instance throughput `P` | Stateless horizontal scaling; streaming SSR; bounded concurrency with fast `503` + `Retry-After` instead of queue collapse |
| Storefront API sub-requests | Shopify cannot tell buyers apart if all calls come from one server IP → throttling | Forward `Shopify-Storefront-Buyer-IP` on every server-side call, as Shopify requires; cache public queries (Hydrogen sub-request cache); private data never cached |
| Checkout creation throttle | Shopify returns `200 Throttled` above its per-minute checkout limit | Client retry with exponential backoff and jitter, as Shopify recommends; clear "high demand" UX; queue page for launches |
| Shopify Admin API | *Verified:* 100 points/s (Standard), 200 (Advanced), 1,000 (Plus), 2,000 (Enterprise); one query may cost at most 1,000 points ([Admin rate limits](https://shopify.dev/docs/apps/build/apis/graphql-admin/rate-limits)) | Never on the buyer path. Merchant jobs budget points, use bulk operations and back off on throttle |
| Merchant app database (D1) | *Verified:* each D1 database is single-threaded — about 1,000 queries/s at 1 ms per query, 10 GB max size on the Paid plan ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/)) | Webhooks land in a durable queue, then idempotent workers write in batches; D1 read replication for reads, last announced as a public beta; per-shop databases or a managed Postgres if measured writes approach the limit |
| Webhook bursts | Order spikes produce webhook spikes; Shopify retries failed deliveries | Acknowledge fast after HMAC verification, enqueue, deduplicate by webhook ID, dead-letter queue with replay |
| Sessions and cart state | In-process state breaks when requests hit different instances | Stateless handlers; cart lives in Shopify; session in signed cookies or a shared store — never instance memory |
| Single host (current frontend) | One VPS is one failure domain | Tier T2+ requires independent hosts or managed container platform across zones/regions (§6) |

## 5. Engineering rules that make scaling a configuration change

These are enforced in code review and, where possible, in tests. Status per rule is tracked in §9.

- **Stateless request handling.** No durable state in process memory; any instance can serve any request.
- **One configuration boundary.** Cache TTLs, timeouts, concurrency limits, upstream URLs and API versions come from typed settings, never literals — so tuning for a larger tier is a config change, not a code change.
- **Public-only caching.** Only anonymous, non-personalised responses are cacheable; cache keys never include cart, customer or session identity. A test must prove private data is never served from shared cache.
- **Timeouts, retries with jitter and retry budgets** on every upstream call; no unbounded retries that amplify an outage.
- **Backpressure over collapse.** When saturated, shed load early with `503` rather than letting queues grow until everything times out.
- **Idempotency** for every mutation and webhook handler.
- **Graceful degradation.** If recommendations or non-critical services fail, shopping and checkout still work.

## 6. Tier-by-tier infrastructure path

| Tier | Target infrastructure | Type of change from previous tier |
|---|---|---|
| **T0 — today** | Hydrogen storefront and Python assistant: two containers on one host behind Cloudflare and Caddy; SQLite with sensitive record payloads encrypted | — |
| **T1 — 10k** | Hydrogen containers (≥2) behind a load balancer; Cloudflare caching of public pages; external uptime probes | Infrastructure addition; application boundaries from §5 must already exist |
| **T2 — 100k** | Independent hosts in ≥2 availability zones or a managed container platform with autoscaling; shared session/cache store; queue-backed webhooks; centralised metrics and alerting | Infrastructure addition + configuration |
| **T3 — 1M+** | Multi-region origin (US + EU) with health-checked load balancing and failover; autoscaling on CPU and request latency; pre-launch cache warming; Shopify Plus with a coordinated capacity review for planned sales; distributed load testing before each major event | Infrastructure addition, provider/commercial change; application, storage and regional-consistency changes verified before promotion |

Kubernetes, microservices and sharding are not assumed. They are introduced only when measurement shows a need.

## 7. Cost principle

Each tier adds real cost: more compute, a load balancer, managed state, monitoring retention, egress and possibly a higher Shopify plan. Costs are quoted at procurement time from current provider pricing, not estimated here. No paid resource is provisioned without explicit owner approval.

### Decision register for paid growth

Nothing below is bought or approved. Each row names what must be measured first, so growth follows evidence. Prices are read from the provider on the day of the decision and approved by the owner before any order.

| Step | Trigger to decide | What changes | Moving over and going back | Cost is counted per |
|---|---|---|---|---|
| CDN caching of public pages | Origin CPU above 60% for 15 minutes at peak, or p95 above 1 s | Cache headers in `response-policy.ts` and a Cloudflare rule; private pages stay `no-store` | Switch the rule off | Plan and rule features |
| Second independent host and load balancer | Any single-host outage that uses the monthly error budget, or T1 traffic | [`deploy/local-scale`](../deploy/local-scale/compose.yaml) layout on two hosts | Point the balancer at one host | Host month, balancer month, egress |
| Outside monitoring with two regions | Before the first paying customer | [`uptime.yml`](../.github/workflows/uptime.yml) replaced or joined by a second prober | Keep the existing check | Check frequency and region |
| Managed database for the assistant | More than one assistant copy, or more than one client | `store.py` behind the same methods; see §11 | Encrypted copy restored into the old database | Instance month, storage, backup storage |
| Durable queue for webhooks and jobs | Webhook processing later than 5 minutes, or queue age growing for an hour | Merchant webhook handlers and `worker.py` | Drain the queue, then return to direct handling | Messages |
| Central logs, metrics and traces | More than one host | Existing structured logs sent to a collector | Stop the export | Ingested volume and retention days |
| Load generators outside this computer | Before any capacity claim above the local test | Profile files in [`tests/load`](../tests/load/profiles/local-smoke.json) | Remove the generators | Generator hours and egress |
| Shopify plan or capacity review | Checkout throttling, or a planned flash sale | Merchant's contract with Shopify | Contract terms | Plan month |

## 8. How capacity will be proven

A capacity claim takes this form, and only this form:

> "Build **X** sustained **N active sessions / R origin rps** on **infrastructure Y** for **duration D**, at **p95 latency L** and **error rate E**; limitations: **…**."

Test programme (k6, arrival-rate executors, scenarios defined in [WORKLOAD-CONTRACT.md](WORKLOAD-CONTRACT.md)):

1. **Single-instance ceiling** — find `P`, the sustainable rps per storefront instance at the latency target.
2. **Horizontal scaling check** — confirm throughput grows roughly linearly from 1 → 2 → 4 instances.
3. **Cold-cache and stampede test** — purge the cache under load; verify coalescing and shedding hold.
4. **Failure tests** — kill an instance, slow down an upstream, and verify recovery and no retry storms.
5. **Tier tests** — T1 and T2 against staging with stubbed Shopify; T3 only with provider coordination. Shopify, Cloudflare and shared hosts are never flooded without authorization.

CI fails on missed thresholds, dropped iterations or missing scenarios. The load workflow is started by hand and runs the one built scenario, a local browse test within the approved limits. The larger tests start in stage 3 of the [roadmap](ROADMAP.md), on infrastructure that is built and approved for them.

## 9. Evidence status

| Capability | Status | Evidence / next step |
|---|---|---|
| Checkout, payments and Functions run on Shopify | **By design** | Architecture; hosted checkout is used |
| Hydrogen frontend behind Cloudflare with immutable browser asset caching | **Live** | [FRONTEND-DEPLOYMENT.md](FRONTEND-DEPLOYMENT.md); cache headers in [`deploy/frontend/nginx.conf`](../deploy/frontend/nginx.conf) |
| Typed settings boundary for the storefront | **Live** | Settings unit tests; in the live release |
| Bounded, public-only Node cache with private-data isolation tests | **Live** | `packages/storefront/tests/unit/cache-node.test.ts`, `hydrogen-node-privacy.test.ts` |
| Stateless multi-instance storefront behind a balancer | **Verified locally** | Two copies behind Caddy on one computer; one copy stopped and started again during the run, 0 of 111 requests failed (2026-12-22). [`deploy/local-scale`](../deploy/local-scale/compose.yaml). Independent hosts are not built |
| Buyer-IP forwarding to Storefront API | **Planned** | Required before any load test against Shopify |
| Queue-backed idempotent webhooks | **Planned** | Stage 3 of the [roadmap](ROADMAP.md) |
| k6 scenario with failing thresholds | **Built** | [`tests/load`](../tests/load/scenarios/browse.js); started by hand in GitHub Actions, refuses a profile above the approved limits |
| Measured per-instance throughput `P` | **Not measured** | The local test stops at 2 request starts per second, far below the limit of a server. Test 1 in §8 measures it |
| Highest measured load | **2 request starts/s, 5 virtual users, 55 s** | Median 11 ms, p95 49 ms, p99 75 ms on a developer computer without internet; not a capacity figure |

## 10. Assistant workload and AI concurrency

The same 1M+ active-user objective includes storefront and support journeys. It does not mean one million simultaneous model generations. Define these quantities separately: active visitors, live support sessions, API request starts, in-flight inference, queued tickets and external mutations. Today, one assistant process/database has configured transactional quotas and request limits; its measured ceiling is unknown.

For `U` active users, support share `s`, messages per active support session per minute `m`, and average model occupancy `L` seconds:

```
model_requests_per_second = U × s × m / 60
in_flight_generations      = model_requests_per_second × L
input_tokens_per_minute   = requests_per_minute × mean_input_tokens
output_tokens_per_minute  = requests_per_minute × mean_output_tokens
```

Calculation example: `U=1,000,000`, `s=0.01`, `m=0.2`, `L=10` gives about 33 requests/second and 333 in-flight generations. If all users send one message/minute, demand instead reaches about 16,667 requests/second and 166,667 in-flight generations. Neither figure has been tested or contracted. Images, web retrieval, context growth, retries and human-review traffic need separate payload and latency distributions.

Provider request/token quotas and shared model availability can constrain the service before CPU does. Admission control must reserve a tenant budget and provider capacity before starting inference, use a bounded queue, expose waiting/retry guidance, and stop paid work when budgets are exhausted. Shed excess requests rather than create an unlimited backlog. Claude's limits count requests, input and output tokens per minute for each organization; text read from the prompt cache does not count as input, and a sharp jump in traffic can be refused even below the limits ([rate limits, checked 2026-12-22](https://platform.claude.com/docs/en/api/rate-limits)). A 1M+ step therefore needs an agreed limit and a gradual ramp.

## 11. Distributed assistant architecture — planned

| Boundary | Required change before horizontal scale | Acceptance evidence |
|---|---|---|
| Identity and tenancy | Stable tenant identity derived from authenticated membership; owner/operator scopes; per-tenant access on every storage/job operation | Negative cross-tenant tests, session rotation/revocation and reviewer-approved role matrix |
| Database | Move single-host SQLite to a managed transactional database with reviewed schema, indexes, connection limits and migration path | Replay-preserving migration, query plans, load measurement, failure/restore drill and encrypted-record parity |
| Queue and scheduling | Durable shared queue; atomic leases and recurring schedule ownership; retry/dead-letter/replay policies | Crash/lease-expiry tests, bounded age/backlog, no duplicate schedule owners |
| Refund/send | Shared order/action lock, idempotency where supported, receipt-first persistence and ambiguous-result quarantine | Concurrent approvals/crashes produce one valid external result or an explicit reconciliation hold |
| Memory/search | Tenant-partitioned encrypted content; bounded context; retrieval/deletion propagates to any search index | Erase/export tests, context bounds and privacy review; no shared retrieval across tenants |
| API execution | Stateless request pods with shared sessions/rate counters and strict body/concurrency limits | Multi-instance identity/cache isolation, backpressure and saturated-load behavior |
| Regional recovery | Regional data-location policy, replica/failover consistency and encryption-key recovery | Named-region disaster drills; action and spending ledger remains consistent |

Do not attach multiple uncoordinated workers to a copied database or put a live SQLite file on a network volume as a scaling shortcut. The current service is an isolated client deployment; multi-client service behavior remains an implementation milestone.

## 12. Dependency, cost and launch budgets

Shopify Admin API quotas are cost-based and scoped to the app/store combination; schedule ticket/order reads and reconciliation within that budget, using returned throttle metadata. Gmail import must preserve dedicated-label filtering, pagination and per-user/project quota limits. Provider-specific throttling and auth failure must not trigger a financial retry. [Shopify limits](https://shopify.dev/docs/api/usage/limits), [Gmail quota](https://developers.google.com/workspace/gmail/api/reference/quota).

Use current configured prices, not prices embedded in application code:

```
AI_cost = input_tokens / price_unit × input_price
        + output_tokens / price_unit × output_price
        + applicable_image_voice_or_tool_cost
monthly_cost = compute + database + queues + observability + backups
             + storage + egress + AI_cost + vendor_plans
```

Before procurement, record forecast and burst demand, regional egress, retention, quota ceilings, failover spare capacity, maximum daily/monthly spend and staffing. Keep cost and latency results in the same capacity report. Future tiers require separately approved commercial terms and spending caps; no resources or paid load are activated by this document.

## 13. Capacity claim gate

Publish a tier result only with build/config/profile hashes, infrastructure, generator and target regions, request/session/inference definitions, sustained duration, p50/p95/p99, errors/timeouts/dropped work, queue delay, token demand, cache state, resources and cost. Include cold-cache, hot-tenant, dependency outage, worker crash and independent-host failure phases. Storefront throughput does not prove assistant throughput, and isolated provider tests do not establish live upstream capacity.
