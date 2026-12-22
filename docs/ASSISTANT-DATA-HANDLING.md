# Support assistant — provider data-handling record

Checked 2026-12-11 against the providers' own pages. This is an engineering record, not legal advice and not a compliance statement. The project is a demonstration: no real customer data is processed today. Every row marked **Blocker** must be resolved before real customer data is sent to that provider.

Re-check this record when the model, the provider, a prompt, a connected service, a region or the kind of data changes.

## What leaves the service

| Flow | Data sent | Destination | Switch |
|---|---|---|---|
| Visitor chat | Message text, optional image, saved preferences, last retrieved web page, store rulebook, catalogue summary | Anthropic; OpenRouter only as fallback | `ASSISTANT_AI_ENABLED` |
| Staff recommendation with the model | Ticket subject and body, customer email address, order number, order amounts and status, rulebook | Anthropic; OpenRouter only as fallback | Per request (`use_ai`), owner only for real tickets |
| Policy drafting | Pasted historical support emails | Anthropic; OpenRouter only as fallback | Owner action |
| Inbox read and reply | Messages under one Gmail label are read; one reply is sent per approved ticket | Google Gmail API | Live actions setting and a stored grant |
| Order lookup and refund | Order number, customer email match, refund amount | Shopify Admin API | Live actions setting and a stored grant |

The policy engine works without any model call. Recommendations from the model are checked by the server against the order and the rulebook before anything is offered for approval.

## Model path: Anthropic first, OpenRouter as fallback

Since 2026-12-22 the source sends requests to Anthropic's own API when an Anthropic key is set. OpenRouter is asked only when Anthropic returned an error status or no connection could be made within `ASSISTANT_AI_CONNECT_TIMEOUT_SECONDS`. A request that was sent and then timed out, a gateway timeout, an unreadable reply and a content refusal are never sent to a second provider. A deployment without an Anthropic key uses OpenRouter alone.

On the direct path Anthropic is the only model processor, so the host, retention and contract questions below about OpenRouter's upstream choice arise only when the fallback is used. For client work that must fix the processor, leave the OpenRouter key empty.

| Topic | What the provider states | Source | Status for real customer data |
|---|---|---|---|
| OpenRouter prompt logging | Prompts and responses are not stored unless the account turns on input and output logging; both related account options are off by default. A sample of prompts is categorised and not kept. | [Data collection](https://openrouter.ai/docs/guides/privacy/data-collection), [Terms](https://openrouter.ai/terms) | Account settings were not re-read today. **Blocker:** confirm both options are off on the account in use. |
| OpenRouter training | OpenRouter states it does not train on inputs or outputs. | [Privacy policy](https://openrouter.ai/privacy) | Recorded |
| `data_collection: "deny"` | The default for every OpenRouter request; `ASSISTANT_AI_DATA_COLLECTION=allow` turns it off. It is a routing filter: requests go only to hosts that state they do not collect user data. It is not zero retention. | [Provider routing](https://openrouter.ai/docs/features/provider-routing) | Default value checked by the offline evaluation |
| Zero data retention | A separate option (`zdr`). For Anthropic models it removes the first-party endpoint and leaves cloud-hosted ones. | [ZDR](https://openrouter.ai/docs/guides/features/zdr) | Not enabled. **Blocker:** decide zero retention or a pinned host before order data or customer email addresses are sent. |
| Which company runs the model | The configured model can be served by Anthropic, Amazon Bedrock, Google Vertex, Azure or Claude Platform on AWS unless routing is pinned. | [Model page](https://openrouter.ai/anthropic/claude-sonnet-5.5) | **Blocker:** the processing host is not fixed, so retention and region are not fixed either. |
| Anthropic retention and training | API inputs and outputs are deleted within 30 days by default; content flagged for policy review is kept longer. Commercial terms state customer content is not used for training. | [Retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), [Commercial terms](https://www.anthropic.com/legal/commercial-terms) | Applies to the direct path and when OpenRouter routes to Anthropic. Bedrock and Vertex terms were not read. |
| Regions | OpenRouter processes in the United States by default. An EU endpoint exists on Business and Enterprise plans with an added platform fee. Anthropic stores data in the United States and offers no EU-only inference option. | [EU routing](https://openrouter.ai/business/eu), [Server locations](https://privacy.claude.com/en/articles/7996890-where-are-your-servers-located-do-you-host-your-models-on-eu-servers) | **Blocker** for EU customers: data would be processed in the United States. |
| Contract | OpenRouter's data-processing agreement is part of its terms and uses standard contractual clauses. A model host chosen by the customer may not count as OpenRouter's subprocessor, and there is no direct contract with the model host. | [DPA](https://openrouter.ai/assets/data-processing-agreement.pdf) | **Blocker:** the contract chain to the model host is unconfirmed. |
| Subprocessors and metadata | A subprocessor list is published. Token counts and latency are stored; the retention period is not stated. | [Trust page](https://trust.openrouter.ai/) | Full list and retention period not confirmed |

## Gmail

| Topic | What Google states | Source | Status |
|---|---|---|---|
| Scope class | `gmail.readonly` is a restricted scope and `gmail.send` a sensitive scope. | [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) | Recorded |
| Testing status | The consent screen is in Testing. Refresh tokens issued in Testing expire after seven days and the test-user list is capped. | [OAuth 2.0](https://developers.google.com/identity/protocols/oauth2) | The owner must consent again each week. Unattended inbox work is not possible in Testing. |
| Production status | A restricted scope whose data is stored or sent through a server needs Google verification and a security assessment by an approved independent assessor, repeated at least yearly. No price is stated on Google's pages. | [Restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification) | Not started. Cost unknown, so it needs a cost check and owner approval first. |
| Limited use | User data may be transferred only for a user-facing feature with consent, for security, or for legal reasons. Using it to train general models is prohibited. Sending it to a third-party model for a reply is not named separately. | [User data policy](https://developers.google.com/terms/api-services-user-data-policy), [Workspace policy](https://developers.google.com/workspace/workspace-api-user-data-developer-policy) | **Blocker** for a client inbox: sending inbox text to the model needs the account holder's informed consent and legal review. The inbox import itself sends nothing to the model; only a model-assisted recommendation does. |

## Shopify

| Topic | What Shopify states | Source | Status |
|---|---|---|---|
| Model training | API and merchant data must not be used to create, train or improve machine-learning systems without consent. Inference is not named. | [API terms](https://www.shopify.com/legal/api-terms), [Partner agreement](https://www.shopify.com/partners/terms) | No training use exists. The no-training statements above cover the providers named. |
| Service providers | Parties that receive merchant data must be bound to use it only to provide their service. | [API terms](https://www.shopify.com/legal/api-terms) | **Blocker:** depends on the unconfirmed contract chain to the model host. |
| Protected customer data | Orders are protected data; name, address, phone and email need a further level. Requirements include data minimisation, retention periods, encryption in transit and at rest, encrypted backups, separated test and production data and an access log. Development stores skip the review, not the requirements. | [Protected customer data](https://shopify.dev/docs/apps/launch/protected-customer-data) | Access for orders and email was granted for development on 2026-12-11; seven of Shopify's sixteen data-protection questions are honestly answered "no" and are listed below. Met today: records are encrypted at rest, transport is TLS, an audit log exists and only a development store is connected. **Open:** encrypted off-host backup (phase 9), a written retention period for merchant order records, and an access log that names each read of customer data. |

## Telling people they are talking to AI

| Rule | Requirement | Source | Status |
|---|---|---|---|
| EU AI Act, Article 50(1) | People must be told they are interacting with an AI system unless it is obvious. It applies from 2 August 2026. | [Article 50](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-50), [timeline](https://ai-act-service-desk.ec.europa.eu/en/ai-act/timeline/timeline-implementation-eu-ai-act) | The storefront panel introduces itself as AI guidance before the first message. Not reviewed by a lawyer. |
| United States | The FTC applies existing consumer-protection law to AI claims. California, Utah and Maine have bot-disclosure rules for commercial contexts. | [FTC](https://www.ftc.gov/news-events/news/press-releases/2024/09/ftc-announces-crackdown-deceptive-ai-claims-schemes) | State texts could not be opened today and were seen only as search summaries. Colorado's current rule is unconfirmed. |

A route to a person is shown in the storefront assistant and in Support Studio, and the assistant is told the configured route or that none exists. This is in source since 2026-12-11 and not yet deployed. The route is a contact page, not a staffed desk; no response time is promised.

## Before real customer data

1. Fix the model host (pinned provider or zero-retention routing) and record its retention and region.
2. Confirm the contract chain from the merchant to the model host, including Shopify's service-provider condition.
3. Confirm the OpenRouter account logging options are off, and read the full subprocessor list.
4. For EU customers: choose EU processing or a documented transfer basis, and complete the controller and processor roles, notices and retention with legal review.
5. For any client inbox: obtain the account holder's consent for model-assisted handling, and decide on Google production verification after a cost check.
6. Write the retention period for merchant order and ticket records and add a per-read access log for customer data.
7. Have the AI disclosure wording and the US state rules checked by a qualified person.

## Not confirmed today

OpenRouter's metadata retention period and full subprocessor list; whether the first-party Anthropic endpoint passes the `deny` filter; Amazon Bedrock and Google Vertex terms; Data Privacy Framework listings; the price of Google's security assessment; the primary texts of the US state laws.
