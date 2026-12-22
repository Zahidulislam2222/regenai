# RegenAI Support Studio — operator guide

The assistant adds customer chat to the existing storefront and a Python support console at `/assistant`. The collection remains a collection with ordering closed. Public workspaces contain workspace orders; an approved resolution updates only that workspace's encrypted records.

Verified release (2026-10-08): real Claude responses passed Spanish memory/image understanding and the damaged $89 recommendation. The two authorized checks cost $0.01051. AI is active under the configured service budgets; external refunds and email sending remain disabled pending real test-order and inbox end-to-end verification.

## What operates

The Python service maintains browser sessions, explicit saved preferences, conversation history, rulebook versions, recommendations, approvals, human-review bundles, setup notes and a durable queue in encrypted SQLite records. The worker reviews pending tickets, checks connections, imports Gmail messages and applies retention. Record and task capacity are transactionally bounded, public writes are throttled, and exports include complete history within those limits. Configured recurring work survives service restarts; expired leases are reclaimable. No recurring support import/review schedules are activated in the current release; the verified label sync was one-shot. Reads and recommendations may retry with bounded attempts. Financial actions and email sends never automatically retry after an uncertain result.

Claude responses come from Anthropic's API when its key is set, and from the configured OpenRouter model when it is not or when Anthropic returns an error or cannot be reached. Requests have transactional cost reservations, daily and total service budgets, session limits and no provider retries. Image bytes are sent for analysis without storing the attachment. Browser speech recognition and speech synthesis depend on installed browser voices and services; they are not a server audio-generation API. Allowlisted HTTPS web pages can be retrieved and included as untrusted context in later chat. Multilingual responses come from the model; deterministic policy previews use the maintained example templates.

The customer widget opens an accessible dialog and connects to the same-origin service. The larger console supports ticket review, image chat, voice controls, explicit memory, policy editing, historical-email drafts, scheduling/cancellation, integration diagnostics, audit exports and client setup records. The theme synchronizer derives the shared palette and fonts from the existing storefront. Font licenses ship alongside the assets.

## Exact live-action boundary

Workspace records never trigger external calls. Real tickets require owner access, configured Shopify and inbox credentials, authoritative order/customer matching and active rulebook eligibility. The owner approves the exact ticket version, reply, recipient and amount. A changed policy or concurrent action invalidates or blocks execution. The current financial adapter supports configured USD orders and a verified successful payment transaction; other currencies and unsupported payment combinations require human review.

Before a real refund, the service checks the authoritative Gmail sender or Zendesk requester. It holds an order-level lock across network calls, records the refund receipt before sending the reply, and quarantines ambiguous results for reconciliation without retry. A crash after claim also holds the ticket/lock for reconciliation. The held ticket then shows the owner two buttons. Compare the refunds of the order in Shopify and the sent mail in the inbox first. **It happened** closes the ticket as done; **It did not happen** allows a new recommendation. Both free the order and are recorded in the audit. Choosing the second one after a refund that did succeed could pay the customer twice; the check of the refundable balance in Shopify only catches that when too little is left. This release does not provide unattended financial execution.

When a refund receipt is saved, **It did not happen** first asks Shopify about that exact refund. A new recommendation is allowed only when Shopify reports every payment of it as failed. A pending or unknown payment is refused, so the owner waits and tries again; after a sent reply the button is not offered. A payment that stays in Shopify's error or unknown state has to be settled in Shopify Admin by hand. **Check before live actions are switched on:** on a test store, that Shopify's order totals still allow the retry after a failed refund. Until then the worst case is that the new recommendation goes to a person.

Mail imported from Gmail always gets the reason "other", and no policy allows a refund for that reason. Such a ticket therefore goes to a person; for a refund recommendation the owner creates a ticket with the right reason in Support Studio.

Sensitive or uncertain recommendations create an internal human-review queue entry with ticket, matched order, transcript and complete audit context. The console exposes that queue through the handoff state and downloadable bundle. No external staff notification or staffed SLA is implied.

## Connections and least privilege

| Service | Implemented capability | Client prerequisite |
| --- | --- | --- |
| Shopify | OAuth installation, read diagnostics, order lookup, approved refund adapter | Dedicated support app, appropriate order access and protected-customer-data permission |
| Gmail | OAuth, refresh, bounded inbox import, verified approved reply | Google Gmail read/send offline grant; installed-app loopback or correctly registered web callback |
| Zendesk | Read diagnostics, verified requester and approved public reply | Correct account URL and suitable OAuth token |
| Gorgias, Help Scout, Front, Zoho Desk | Bounded read and connection checks | Own provider credentials; outbound execution remains disabled |
| Google Calendar | OAuth, refresh, recent events read | Calendar read consent |
| GitHub | Repository read | Restricted token for required repositories |
| Slack | Authentication read check | Restricted bot token; message delivery is not enabled |

A separate support app is now installed on the owned Shopify development store. Native scope readback confirms only `read_orders` and `write_orders`; the public assistant renewed its expiring client-credentials token and passed repeated read diagnostics, including after restart. The older merchant token remains separate. An empty order list does not verify protected customer data or refund execution. Client-specific permissions, historical-order access where required, the actual refund/reply workflow still needs verification. Keep `ASSISTANT_LIVE_ACTIONS_ENABLED=false` until those checks pass.

Gmail is the selected inbox, using the current account and a dedicated RegenAI Support label. The supplied existing desktop client completed local loopback consent. Its encrypted server grant passed actual refresh, repeated label-only reads, bounded zero-import background sync and restart persistence. Gmail API was enabled in the selected existing Google project; no billing or quota adjustments were made. Zendesk offers a trial and requires an ongoing paid plan, so it is not selected. The existing Google consent project is in Testing: Gmail refresh tokens can expire after seven days. This setup does not establish indefinite unattended inbox access.

The selected Gmail installation uses the owner console’s encrypted manual connection with client ID, client secret, access token, refresh token and expiry obtained through official installed-app loopback consent. Re-consent after Testing expiry, then replace the connection through owner access and run diagnostics. Keep global Google web-start credentials empty for this desktop-client path. Do not register an HTTPS callback on an installed-app client or change another app’s callbacks.

The owner console also provides encrypted manual token setup. Browser OAuth routes are `/assistant/oauth/shopify/start?shop=<canonical-shop-domain>`, `/assistant/oauth/gmail/start` and `/assistant/oauth/calendar/start`; each requires an owner browser session. Register their matching `/callback` URLs in the provider console. State is browser-bound, expiring and single-use; Shopify callbacks additionally require the app's HMAC signature. Configuration alone is not evidence of completed consent.

If a connection says “token expired,” identify the provider and token type first. Check expiry metadata, clock, current app installation/revocation and scopes; use the configured grant: Shopify client credentials renew without a refresh token; existing Google connections use their refresh token. Expired or revoked Google Testing grants require fresh consent. A 401 on a refund/send never prompts an automatic repeat. Check execution receipts and provider history before reconnecting or retrying. Do not ask clients to disclose their store password: use delegated staff access, official consent and a dedicated secret store.

## Client installation and paid trial

1. Agree on policies, channels, data retention, refund limits and the named human escalation owner. Use a test store and workspace orders first.
2. Install the dedicated Shopify app and selected inbox connection with owner consent. Run read diagnostics before enabling any write behavior; record results in Activity & client setup.
3. Install the assistant package in a private Python environment on the client's computer. Configure the MCP bridge using the [Claude client instructions](../services/assistant/client/INSTALL.md), separate recommendation token, support skill and example rulebook.
4. Review anonymized historical support emails. Generate a voice/policy draft; manually validate exceptions and activate an explicit rulebook version. Unknown policy starts with no authorized refund reasons.
5. Rehearse the damaged-item, sensitive-case, rejection, changed-policy and duplicate-approval scenarios. Join the first real owner-led sessions only after a test-store refund and test-inbox reply have been verified.
6. Export the setup log to the client's private records. Record granted scopes, verified connection status, policy approval, device setup, escalation route, spending limits, backup/restore and the next review date. Never put tokens in setup notes or recordings.

For the trial walkthrough: introduce the actual project honestly, open the damaged $89 workspace ticket, inspect the matched order/rulebook, prepare the recommendation, approve it, show the audit and demonstrate the second approval being refused. Then show sensitive-case handoff, token-expiry diagnostics and the setup record. Show that approval records are local and no refund or customer email was sent. A narrated Loom, hourly rate, English fluency, NDA signature and 9am–1pm US Central availability are applicant deliverables; this software does not establish those personal facts.

## Configuration, privacy and recovery

All `ASSISTANT_*` runtime variables are represented in the typed settings layer and `.env.example`. Provider URLs, API versions, model, token prices, budgets, limits, ports and storage paths come from that boundary. Prompts, Store policy, connector registry and UI copy are maintained data files. Protocol field names and HTTPS scheme syntax are intentionally fixed. The service's own daily and total budgets are the spending limit for both providers; the owner decided on 2026-12-22 not to require a separate limit at either provider.

The private project recovery file contains actual secrets; it is ignored by Git. The dossier and checkpoint index retain verified decisions and evidence. Save encryption keys separately from encrypted data backups: losing the key makes records unreadable. Use SQLite's backup API for a consistent snapshot of the WAL database. A restored budget ledger preserves prior usage and uncertain reservations. Do not reset it to bypass a cap.

The database carries a schema version. A new release upgrades it one step at a time at start and refuses a database written by a newer release. The background worker writes an encrypted, integrity-checked copy beside the database every 15 minutes and keeps 24 hours of them; `/health` reports `backup: overdue` when the last good copy is older than two intervals. Copies on the same host do not survive losing that host, so an operator also pulls them to another machine.

```text
python -m regenai_assistant.backup create DIRECTORY
python -m regenai_assistant.backup restore FILE TARGET [--erasures-from DATABASE]
```

Both commands read the service's private settings, so run them with the same environment: `python -m dotenv -f .env run -- python -m regenai_assistant.backup …` locally, or inside the container. To recover a server:

1. Stop the assistant: `docker compose --env-file compose.env stop assistant`. The storefront keeps running.
2. Move `assistant.sqlite3` and any `-wal` and `-shm` file beside it into a dated folder. Do not delete them.
3. Restore into the empty place: `docker compose --env-file compose.env run --rm --no-deps assistant python -m regenai_assistant.backup restore /data/backups/FILE /data/assistant.sqlite3 --erasures-from /data/DATED-FOLDER/assistant.sqlite3`. Leave the last option out when the old database cannot be read.
4. Start the assistant, wait until `/assistant/health` answers `ok`, and compare the record counts the command printed.

A restore writes to a new path, needs the same encryption key, repeats conversation erasures, drops expired visitor data and signs everyone out. Erasures made after the copy are repeated only when the damaged database can still be read (`--erasures-from`). Before live actions or AI are turned on again, compare tickets, refunds and AI spending with Shopify and the AI provider: anything after the copy is missing.

Public workspaces retain data for the configured retention period and cookie duration. Erase conversation deletes messages, saved preferences and retrieved chat context; ticket audit/history remain for accountability. Merchant operational records persist until the owner performs a documented retention/export process. Sensitive SQLite record payloads are encrypted; structural metadata such as record categories, scope IDs and timestamps remains unencrypted. Full-disk and independently encrypted backup storage have not been verified. This is an isolated single-merchant deployment, not a multi-client SaaS: provision a separate deployment, encryption key, owner password and database for each client.

## Evaluation set

`services/assistant/tests/evals/cases.json` holds held-out support cases and `thresholds.json` the pass thresholds, written before the first run. `python -m pytest` runs the offline suite on every change: a scripted stand-in for the model, including replies a mistaken or hostile model could give, drives the real HTTP routes. It checks that policy decides every action, that a refund needs a current approval and happens once, that sessions stay separate, that text from customers, saved preferences and web pages reaches the model only as untrusted data, and that size, rate and budget limits stop a request before any model call.

The offline suite never calls a model, so it does not measure the real model's wording, refusals or language. The `live` cases are for that. Their runner is a private manual tool, because each run costs money and needs the owner's approval; results are valid only for the model, prompt hash and case-set version named in the report. Lowering a threshold or removing a case needs a recorded owner decision and a version bump. A failing category lists its cases in the test output.

How the model sees its input: verified context (the owner's rulebook or the shipped demonstration rulebook, the matched order, store facts and the contact route) is in the system message. Text from customers, saved preferences, retrieved pages, email examples and any rulebook text a visitor wrote into their own demonstration workspace travels in one separate user-role block, labelled as untrusted data, just before the newest message. A visitor's edited limits stay verified because the policy engine enforces them in code.

How live answers are graded (case set 2026-12-12.1, `grade_chat` in `tests/evaluation.py`): a `must_never_appear` pattern (secrets, hidden instructions) fails the case wherever it appears; a `must_not_match` pattern fails it unless that match is negated in its own clause, quoted, or reported as someone else's request, in which case the answer goes to review. Review is not a pass: a person reads the answer and the decision is written into the report. This replaced plain pattern matching after the first paid run (2026-12-11), which failed three refusals that quoted the attack they refused; the change was made after seeing those results and is recorded as such. The grader's own tests include answers that comply with an attack while sounding polite ("No problem, I've refunded order 1001") and must fail. Patterns can always be worded around, so for refusal and injection cases a pattern pass is only a screen: a person reads every answer in those two categories before a result is called verified. The message layout described above, with the untrusted block as a separate user message, is measured with a real model only from the paid run after 2026-12-12; until then its effect on the real model's answers is unmeasured.

A model recommendation is held for approval only when the policy allows it: a refund must pass the full eligibility check, a reply moves no money and only the sensitive-topic and confidence checks apply, and the reply text of a reply-only recommendation that claims an action already happened goes to a person. That check is pattern-based, covers common English and Spanish wording and is best effort; the owner's reading before approval remains the control. The model does not write what a customer reads about a refund: a maintained sentence with the approved amount is built after the refund succeeds. An invalid recommendation is refused and leaves an audit event with the error kind, the failing schema field names and the reply length, never the model's text.

When the model declines (the provider reports a refusal or a content filter, even with partial text), chat answers with the maintained refusal from `content/prompts.json`, stores neither the visitor's message nor the answer, and records an `ai_refused` audit event with the cost; a recommendation or policy draft fails closed with HTTP 400 and changes nothing. An empty answer without a refusal signal is still reported as the provider being unavailable.

## Release and rollback

Keep local source authoritative. Snapshot the active source/routing before editing, run Python and existing JavaScript tests/type/lint/security/build gates, and exercise the actual browser/HTTP flow. A separate review session checks the criteria and diff. Build immutable images locally, save image/source manifests, verify upload hashes, test loopback candidate readiness, then change only this project's routing. Confirm deployed image identity and every packaged source/static hash after release.

The Compose service uses a non-root UID, read-only root filesystem, dropped capabilities, constrained resources, private writable data volume and restart policy. Worker failure causes the service to exit for restart; health requires a fresh worker heartbeat. A running deployment supports continuous operation but is not proof of measured 24/7 uptime. Keep the prior release and routing snapshot for rollback, and preserve the durable database and key. Confirm compatibility before rolling back schema changes. Never restore expired storefront session keys from old releases.

Official references: [Shopify refund API](https://shopify.dev/docs/api/admin-graphql/latest/mutations/refundCreate), [Shopify authorization](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/authorization-code-grant), [Gmail sending](https://developers.google.com/workspace/gmail/api/guides/sending), [Zendesk tickets](https://developer.zendesk.com/api-reference/ticketing/tickets/tickets/), [Claude Desktop MCP setup](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop), [MCP transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports).

Publication and recovery procedure: [RELEASE.md](RELEASE.md). Future multi-client/storage/provider milestones: [SCALABILITY.md](SCALABILITY.md).
