# RegenAI support assistant acceptance contract

Updated 2026-12-22. The assistant adds a Python service and a browser interface to the storefront. It supports continuous background operation and an owner-supervised support workflow. Approval is required before financial or outbound communication actions. A running service is not evidence of measured 24/7 uptime.

## Required behavior

| Area | Acceptance |
| --- | --- |
| Conversation | Natural-language answers, persistent session isolation, multilingual replies and explicit memory deletion. |
| Support | Inspect ticket and authoritative order data, use the current store rulebook, recommend a resolution, obtain approval, execute once and attach full audit/history to handoffs. |
| Merchant policy | Versioned editable rules and voice; draft policies from supplied historical email examples, with owner review before activation. |
| Operations | Durable scheduled work, retries, restart recovery, readiness, bounded costs and setup/incident logs. |
| Connections | Least-privilege Shopify and inbox connectors; expiring-token recovery and integration diagnostics. Unconfigured services stay disabled. |
| Multimodal | Image understanding, live-web retrieval and voice/media adapters with truthful availability indicators. |
| Delivery | Claude installation guide, MCP tools, skill/rulebook files, and a setup record for each client. |
| Security | Server-only credentials, authorization and isolation on every endpoint, same-origin mutation protection, bounded inputs, encrypted private records and no secret logging. |
| Release | Tests, type/lint/security/build gates, real HTTP/browser flows, independent review, pre-deploy drift snapshot, rollback and local/live hash parity. |

## What it must never do

- Spend money or send a message without a person's approval of the exact ticket version, amount, recipient and text.
- Repeat a refund or email after an unclear result.
- Describe a workspace example as a real Shopify refund or a sent email.
- Decide a health, legal or safety question. These go to a person.
- Show one visitor's or client's data to another.

## Result

| Requirement | State |
|---|---|
| Conversation, memory, languages, image understanding | Live |
| Policies, recommendations, approvals, hand-over, audit | Live |
| One refund and one reply per approval | Verified on a test order; switched off on the live site |
| Shopify and Gmail connections | Verified in December 2026; the Gmail permission has to be renewed. Other inboxes are built and need the client's own access |
| Restart, backup and recovery | Live; restore tested, recovery on a new server not tried |

Checks and limits are in [EVIDENCE.md](EVIDENCE.md#assistant-quality).
