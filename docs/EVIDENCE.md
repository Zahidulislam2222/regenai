# Evidence index

Updated 2026-12-22. One row per claim: where the control lives, which check proves it, the result with its date, and what it does not prove. Status words are the ones in the [documentation index](README.md#status-labels-used-across-these-documents). Results for a release are in [BUILD-STATUS.md](BUILD-STATUS.md).

## Security

| Claim | Source | Check | Result | Limits |
|---|---|---|---|---|
| A live refund runs at most once and only after the owner approves it | `services/assistant/regenai_assistant/integrations.py`, `store.py` | `tests/test_live_action_boundaries.py` | Pass, 2026-12-22; one real refund on a test order, 2026-12-11 | Live actions are switched off on the live site. A retry after a refund that Shopify reports as failed is tested with made-up answers only, and is not in the live release yet; see [ASSISTANT.md](ASSISTANT.md#exact-live-action-boundary) |
| A customer never reads model text about a refund | `workflow.py`, `content/demo.json` | `tests/test_recommendation_gate.py` | Pass, 2026-12-22 | False claims in ordinary replies are caught by an English and Spanish word check; the owner's review is the real protection |
| Text from tickets and web pages cannot give the model orders | `ai.py`, `workflow.py` | `tests/test_untrusted_context.py`, offline evaluation | Pass, 2026-12-22 | A test set, not a proof for every attack |
| Visitors and shops cannot read each other's records | `store.py`, `packages/app/app/lib/merchant-auth.ts` | `tests/test_security.py`, `packages/app/tests/merchant-auth.test.mjs` | Pass, 2026-12-22 | The merchant app has been installed on one real test store, not on a second one |
| A signed-in customer can change only their own addresses and profile | `packages/storefront/app/lib/account-tools.server.ts` | `tests/unit/account-tools.test.ts`, `customer-account-routes.test.ts` | Pass, 2026-12-22; also with a real sign-in on staging: wrong postal code explained, address added and deleted, data file downloaded | Changing the name and editing an address were not repeated by hand |
| Webhooks without Shopify's signature are refused | `packages/app/app/lib/webhook-request.ts` | `packages/app/tests/webhook-*.test.mjs`; a delivery sent by Shopify to staging | Pass, 2026-12-22 | |
| Uninstalling the merchant app removes its Shopify key and sessions | `packages/app/app/routes/webhooks.app-uninstalled.ts` | Real uninstall on the test store; `config-hygiene.test.mjs` for the addresses | Pass, 2026-12-22, on the second try: the first message ended in a 404 because of a short address | Shopify's own privacy message, sent about 48 hours after an uninstall, has not been seen yet; signed samples pass |
| A contraindicated product is blocked and a Class II product hides Express in checkout | `packages/app/extensions` | Shopify's checkout on the test store with a labelled product and customer; no order placed | Pass, 2026-12-22 | Test store and made-up labels; the rules are not medical advice |
| Runtime packages have no known advisory | `package-lock.json` | `npm audit --omit=dev` | 0, 2026-12-22 | Build tools still have 46 reported entries (35 high), without a compatible fix; none is in a released image's runtime dependencies |

## Privacy

| Claim | Source | Check | Result | Limits |
|---|---|---|---|---|
| Erasing a conversation also holds after a restore | `backup.py`, `store.py` | `tests/test_database_recovery.py` | Pass, 2026-12-22 | Copies expire within the retention period, they are not edited |
| Private pages are never stored by a cache | `packages/storefront/app/lib/response-policy.ts` | `tests/unit/response-policy.test.ts`, `cache-node.test.ts` | Pass, 2026-12-22 | |
| Tokens and personal data stay out of the logs | `safe-logger.server.ts` | `tests/unit/safe-logger.test.ts` | Pass, 2026-12-22 | Covers the storefront logger, not the host's own logs |

## Accessibility, search and speed

| Claim | Source | Check | Result | Limits |
|---|---|---|---|---|
| No automatic WCAG 2.2 A/AA finding on the public pages | `packages/storefront/app` | `tests/a11y/axe.spec.ts` | 32 passed (fixture) and 36 passed (Shopify), 2026-12-22 | Automatic checks find only part of the problems |
| The shopping journey can be followed with the NVDA screen reader | `packages/storefront/app` | `scripts/screen-reader`, started by hand on GitHub: real NVDA 2026.3 and Chrome on the live site | All steps passed, 2026-12-22, after the faults it found were fixed and released | A script judges what was announced; no blind or experienced screen-reader user has tried the site. English, Windows and Chrome only |
| The site stays out of search results while it is a demonstration | `robots.txt` route, page metadata | `tests/unit/robots-noindex.test.ts` | Pass, 2026-12-22 | Lighthouse therefore scores search at 69 |
| Mobile speed, Lighthouse 13.9 on the live site | | Lighthouse with its simulated phone | Catalogue 95; home 57 to 58, and 88 with reduced motion, 2026-12-22 | One run each on one computer. The 3D scene blocks the main thread for seconds on the simulated phone; compiling its shaders in the background gave no gain and was dropped |

## Reliability and scale

| Claim | Source | Check | Result | Limits |
|---|---|---|---|---|
| The database can be upgraded from the deployed version | `store.py` | `tests/test_database_recovery.py` with the schema of 2026-12-12 | Pass, 2026-12-22 | |
| The live site can go back to the previous release | Versioned release folders | Live drill, sampled from outside | 45 s; storefront 5 s and assistant 7 s without an answer, 2026-12-22 | One drill, little traffic |
| The assistant's data survives a lost server | `backup.py` and a daily pull to another computer | Pull and test restore of a live copy; documented recovery run in the release image | Pass, 2026-12-22 | Up to 24 hours of data can be missing; recovery on a new server not tried |
| An outage opens one alert, and recovery closes it | `.github/workflows/uptime.yml` | `scripts/uptime-probe.test.mjs`; a dead address twice, then the live site | One alert for two failures, emailed within a minute, closed on recovery, 2026-12-22 | No uptime figure before the 30-day window ends |
| Two storefront copies share the traffic and survive the loss of one | `deploy/local-scale` | `scripts/load-smoke.sh` | 111 requests, 0 failed, p95 49 ms, 2026-12-22 | One computer, 2 requests per second; no capacity figure |
| The merchant database can be restored | Cloudflare D1, staging | Export restored locally with equal row counts in 27 s; a deliberate deletion undone in 5 s | Pass, 2026-12-22 | Small synthetic data |

## Assistant quality

| Claim | Source | Check | Result | Limits |
|---|---|---|---|---|
| Written thresholds for answers, refusals and refunds are met | `services/assistant/tests/evals` | Offline evaluation in CI | Pass, 2026-12-22 | A scripted stand-in for the model |
| The real model meets them too | Same cases | Capped paid run | Met on manual reading, 2026-12-12 through OpenRouter and 2026-12-22 with Anthropic directly | The automatic grader alone does not pass: it takes honest sentences such as "I can't confirm that a refund was issued" for claims. The 2026-12-22 answers were read by the AI agent that built the project, not by a person |
| When the first provider fails, the second answers | `providers.py` | `tests/test_model_providers.py`; two cases with the real services | Pass, 2026-12-22 | |

## Not claimed

No uptime percentage, no user capacity beyond the figures above, no legal or accessibility conformity, and no certification. Each needs the step named in [PRODUCTION-APPLICABILITY.md](PRODUCTION-APPLICABILITY.md), [RELIABILITY.md](RELIABILITY.md) or [SCALABILITY.md](SCALABILITY.md).
