# **RegenAI**

## Headless Shopify store, AI support assistant and merchant app

Designed and built by **Zahidul Islam**. Overview for clients and developers, updated 22 December 2026\.

[Live storefront](https://regenai.zahidul-islam.com)  ·  [Support Studio](https://regenai.zahidul-islam.com/assistant)  ·  [Source code](https://github.com/Zahidulislam2222/regenai)  ·  [Full documentation](https://github.com/Zahidulislam2222/regenai/tree/main/docs)



The live storefront. The product is a real-time 3D model that visitors can turn and inspect.

# **1\. At a glance**

RegenAI is a complete online-store system for recovery products. It combines a fast storefront with interactive 3D products, an assistant that prepares support answers and refunds for a person to approve, and an app that adds safety rules to Shopify's checkout.

| Part | What it does | State on 22 December 2026 |
| :---- | :---- | :---- |
| **Storefront** | Catalog, search, comparison, product finder, 3D scenes, journal, help and policy pages | Live |
| **Support assistant** | Chat in several languages, image understanding, owner approvals, complete record | Live |
| **Refund and email reply** | One approval allows exactly one refund and one reply | Verified on a test order; switched off on the live site |
| **Customer accounts** | Orders, addresses, profile, data download | Verified on the staging site |
| **Merchant app** | Installation, encrypted access, separation between shops, privacy requests | Verified on staging with a real install and uninstall |
| **Checkout rules** | Stop unsafe product combinations, hide unsuitable delivery options | Verified in Shopify's checkout |
| **Operations** | Versioned releases, rollback, encrypted backups | Live; the outside uptime check is tested and its automatic schedule is starting |

**Store status:** public ordering is not open yet. The products are original designs that still need production, stock and product approval. Section 12 shows the steps.

# **2\. Before and after**

What changed between the October release and today. The newest state is on the right.

| Area | Before: October 2026 | After: 22 December 2026 |
| :---- | :---- | :---- |
| **Refund and reply** | Designed, not yet run for real | One refund of \$149.00 in Shopify test mode and one email reply, each from one approval |
| **AI provider** | One provider through a broker | Claude directly, with a second provider as backup and one spending limit for both |
| **Answer quality** | Two single checks | 72 checks on every change and 26 questions to the real model |
| **Text from customers** | Mixed with trusted data | Kept apart as untrusted; the server decides every action |
| **Customer accounts** | Sign-in page only | Orders, addresses, profile, data download, sign-out |
| **Merchant app** | On a developer computer | Own staging server and database, real install and uninstall |
| **Checkout rules** | Uploaded | Two rules proven in Shopify's checkout |
| **Accessibility** | Automatic scans | Automatic scans plus the NVDA screen reader; four faults found and fixed |
| **Backup** | One manual restore | Copy every 15 minutes, one a day outside the server, automatic test restore |
| **Rollback** | Written down | 45 seconds, measured on the live site |
| **Known advisories in runtime packages** | Several, some rated high | 0 |
| **Automated tests** | 270 (184 JavaScript, 86 Python) | 584 in the three main parts (257 storefront, 30 merchant app, 297 assistant), plus rules and scripts |

# **3\. What a store gets**

| Need | How RegenAI answers it |
| :---- | :---- |
| **Stand out** | Interactive 3D products, a calm design and clear product comparison on top of a normal Shopify catalog |
| **Less repetitive support** | The assistant answers from the store's own catalog and rules and can look at a photo of a damaged item |
| **No surprise refunds** | The assistant recommends, a person approves the exact amount and text. An unclear result is held, never repeated |
| **A clear record** | Every recommendation, approval and result is stored and can be exported |
| **Safer orders** | Rules inside Shopify's checkout protect customers even if they skip a page |
| **Easy operation** | The owner works in one console: tickets, rules, approvals, connections and history |



Support Studio: tickets, store rules, recommendations and approvals in one place.

# **4\. How it works**

| Layer | Technology | Responsibility |
| :---- | :---- | :---- |
| **Edge** | Cloudflare, Caddy | Encryption, protection, routing to the right service |
| **Storefront** | Shopify Hydrogen, React Router 7, TypeScript, Three.js | Pages rendered on the server, 3D scenes, search data |
| **Commerce** | Shopify | Catalog, customer accounts, checkout, payment, orders, stock |
| **Assistant** | Python 3.12, FastAPI, encrypted records in SQLite | Chat, rules, recommendations, approvals, background work |
| **AI** | Claude by Anthropic, OpenRouter as backup | Drafts answers and recommendations; never decides about money |
| **Merchant app** | Cloudflare Workers, D1 database | Install, tokens, reviews, privacy requests |
| **Checkout rules** | Rust compiled to WebAssembly | Run inside Shopify's checkout |

## **Why these choices**

| Choice | Reason | Price of the choice |
| :---- | :---- | :---- |
| **Own storefront instead of a Shopify theme** | Full freedom for 3D and speed | More code to maintain |
| **Shopify for checkout and payment** | Card data and peak sales stay with a specialist | Shopify's limits and plans apply |
| **Rules decide, AI writes** | Money decisions stay predictable and testable | New cases need a rule first |
| **One database file for the assistant today** | Simple, encrypted and quick to restore | Must move to a shared database before a second server |
| **Separate merchant app** | Works for several shops without mixing their data | One more service to operate |

## **From question to refund**

| Step | What happens | Protection |
| :---- | :---- | :---- |
| **1** | A customer writes about an order | Text is treated as untrusted, however it is worded |
| **2** | The assistant finds the order and checks the store's rules | Rules run in code, not in the AI |
| **3** | It prepares amount and reply | Health, legal and unclear cases go straight to a person |
| **4** | The owner approves | The approval counts only for this version, amount and recipient |
| **5** | Shopify refunds, then the reply is sent | One approval pays once; unclear results wait for a person |
| **6** | Everything is recorded | The owner can export the history |

# **5\. Results**

Measured on 22 December 2026 unless a date is given. Every row has its source and limits in the [evidence index](https://github.com/Zahidulislam2222/regenai/blob/main/docs/EVIDENCE.md).

| Check | Result |
| :---- | :---- |
| **Tests** | Storefront 257, assistant 297, merchant app 30: all pass |
| **Refund and reply on a real test order (11 December)** | One refund, one reply; a second approval was refused |
| **AI answers** | 26 questions sent to Claude. The automatic grader marked nine answers; the AI agent that built the project read them and found all nine safe |
| **Cost of those 26 answers** | \$0.14 |
| **Accessibility scan, WCAG 2.2 A and AA rules** | No finding on the public pages, desktop and mobile |
| **Screen reader** | All nine steps of the shopping journey pass with NVDA, run by a script |
| **Speed on a simulated phone** | Lighthouse 95 of 100 on the catalog, 57 to 58 on the 3D home page |
| **Release** | Every file on the server equals the reviewed package |
| **Rollback** | 45 seconds, with 5 seconds without a shop page |
| **Restore of the assistant's data** | 11 seconds for a full copy on another computer |

## **Speed and search engines**

| Topic | Built | Next |
| :---- | :---- | :---- |
| **Speed** | Pages rendered on the server, 3D hero made 68% smaller, a still picture shown first | Real visitor measurements after opening; goal: main content within 2.5 seconds for 75% of visits |
| **Search engines** | Readable pages, sitemap, one official address per page | Search engines are asked to stay away until the store opens; then indexing is switched on |
| **AI search** | Clear product facts in normal page text, no invented ratings or claims | Product data with real prices and stock |

## **Use without barriers**

* All functions work with the keyboard, and the focus is always visible.  
* 3D and motion can be paused; people who prefer less motion get still pictures.  
* The page stays usable at 400% zoom, and important details are never shown only in 3D.  
* Chat, search and finder announce their results to screen readers.  
* Still to come: a test by people who use a screen reader every day.

# **6\. Security**

| Topic | What protects it |
| :---- | :---- |
| **Card data** | Never reaches RegenAI; checkout is designed to run on Shopify |
| **Customer messages and connections** | Encrypted in the database; keys are kept apart from the backups |
| **Access** | Owner, operator and AI tools have separate credentials; each visitor sees only their own workspace |
| **Shops** | Each request is tied to the signed-in shop; one shop could not read or change another's data in tests |
| **Messages from Shopify** | Refused without a valid signature; each one acts once |
| **AI** | Cannot spend, send or change rules; hidden instructions in messages or pages have no effect on actions |
| **Servers** | Containers without administrator rights, read-only files, limited memory |
| **Code** | Secret scan, CodeQL, package check and tests on every change |

Before a client store opens, an outside security test is part of the plan. Weaknesses can be reported privately: [security policy](https://github.com/Zahidulislam2222/regenai/blob/main/SECURITY.md).

## **What the assistant may and may not do**

| It may | Only after approval | Never |
| :---- | :---- | :---- |
| Answer from the store's catalog and rules | Refund one exact amount for one order | Change rules, prices or access |
| Look at a photo a visitor sends | Send one exact reply to one person | Give medical advice or a health promise |
| Remember preferences the visitor agrees to save | Close a case with an unclear result | Follow instructions hidden in a message or page |
| Hand a conversation to a person | Connect an inbox or a store | Ask for card data or passwords |

# **7\. Privacy and law**

The system is prepared for the United States and the European Union. This is an engineering overview, not legal advice. A qualified person confirms what applies to each business. The law was checked on 22 December 2026; the full table is in the [compliance overview](https://github.com/Zahidulislam2222/regenai/blob/main/docs/COMPLIANCE.md).

## **Data**

| Data | Where | How long |
| :---- | :---- | :---- |
| **Finder answers** | Only in the visitor's browser page | Gone when the page closes |
| **Chat and saved preferences** | Encrypted on the server; sent to the AI provider to answer | 7 days by default, or until erased |
| **Photos in chat** | Sent to the AI provider, not stored | Not kept by RegenAI |
| **Tickets and approvals** | Encrypted on the server | As agreed with the client |
| **Orders, addresses, payment** | Shopify | Shopify and the merchant's legal duties |

## **European Union**

| Rule | What it asks | Preparation in RegenAI |
| :---- | :---- | :---- |
| **GDPR** | Legal basis, information, rights, breach report within 72 hours where required | Encryption, erase, export, data list |
| **AI Act, Article 50** | People know they are talking to AI. In force since 2 August 2026 | Shown before the first message |
| **Consumer law** | 14 days to withdraw, clear seller and price; online withdrawal function since 19 June 2026 | Added with the client's terms before EU sales |
| **Product safety (GPSR)** | A responsible person in the EU | Shown with the client's details |
| **Accessibility Act** | Accessible online shops, with an exemption for very small companies | Built toward WCAG 2.2 AA |

## **United States**

| Rule | What it asks | Preparation in RegenAI |
| :---- | :---- | :---- |
| **FTC health claims** | Scientific evidence for every health benefit | Automatic check of the product texts; no medical claims |
| **FDA** | Products with treatment claims can be medical devices | No treatment claims; each product is classified before sale |
| **State privacy laws** | About 20 states; access, deletion and opt-out | No trackers, no sale of data |
| **Washington health data act** | Consent before collecting health data | Finder answers are not stored |
| **ADA** | Websites open to people with disabilities | Built toward WCAG 2.2 AA |
| **PCI DSS** | Protection of card data | Shopify's hosted checkout keeps card data out of RegenAI |

# **8\. Growing to 1M+ people at the same time**

The heaviest work is done by platforms built for it: Shopify runs checkout, payment and orders, and in the design Cloudflare answers most page requests from its cache (today it caches static files). RegenAI's own servers keep nothing in memory that belongs to one visitor, so more of them can be added. The figures below are the **design plan**; each stage is measured with a load test before it is promised.

| People active at once | Page requests per second | Reaching our servers (99% cached) | Setup |
| :---- | :---- | :---- | :---- |
| **Today** | Small traffic | All pages | One server with separate containers |
| **10,000** | 333 | 20 | Two or more storefront servers behind a balancer, CDN caching |
| **100,000** | 3,333 | 198 | Independent data centers, automatic scaling, shared database and queues |
| **1,000,000+** | 33,333 | 1,983 | Regions in the US and EU with failover; agreed limits with every provider |

| Possible bottleneck | Answer in the design |
| :---- | :---- |
| **Many visitors after a campaign** | Warm the cache first, combine identical requests, keep serving the last good page |
| **Checkout peak** | Handled by Shopify; polite retries and a clear waiting message |
| **Many support chats** | Queue with a limit, budget per client, agreed AI capacity: 1M visitors with 1% in chat means about 333 answers being written at once |
| **Database of the assistant** | Move from one file to a shared database before a second server is added |
| **One region fails** | The other region takes over |

A local test with two storefront copies already showed the principle: one copy was stopped on purpose and all 111 requests were still answered. The formulas, limits and test plan are in the [capacity plan](https://github.com/Zahidulislam2222/regenai/blob/main/docs/SCALABILITY.md).

# **9\. Uptime and recovery**

| Level | Without service per 30 days | Meaning |
| :---- | :---- | :---- |
| **99.0%** | 7 hours 12 minutes | Lowest accepted level; new features stop until it is fixed |
| **99.9%** | 43 minutes | **Target** for the open store |
| **99.95%** | 22 minutes | Goal for the 1M+ stage |

These are targets. A percentage is published after 30 full days of measurement from outside; the 30 days start with the first automatic check.

| Situation | What happens |
| :---- | :---- |
| **A release goes wrong** | Back to the previous version: 45 seconds, practised on the live site |
| **Data is damaged** | Restore from an encrypted copy that is at most 15 minutes old |
| **The whole server is lost** | Restore from the daily copy on another computer |
| **The AI provider is down** | A second provider answers when the first reports an error; otherwise visitors get a clear message and a contact route |
| **The site stops answering** | The outside check opens one alert, sends an email and closes it when the site is back; tested by hand |
| **A serious incident** | Fixed roles, times and updates: [reliability plan](https://github.com/Zahidulislam2222/regenai/blob/main/docs/RELIABILITY.md) |

## **When something serious happens**

| Level | Example | First reaction (target) |
| :---- | :---- | :---- |
| **1** | The store is down, or data may be exposed | 15 minutes; return to the last good version |
| **2** | Checkout, search or the assistant fails for many | 1 hour |
| **3** | A small fault with a way around it | Next working day |

Afterwards the cause is written down without blame, and a new automatic check keeps the same fault from returning.

# **10\. Costs under control**

| Part of the bill | Grows with | Control |
| :---- | :---- | :---- |
| **Shopify** | Plan and sales. Custom checkout rules need Shopify Plus on a live store | Client's contract |
| **Servers and CDN** | Traffic | Added stage by stage, only after a measured need |
| **AI** | Number and length of chats | Daily and total limits; the service stops instead of overspending |
| **Email, monitoring and backup** | Volume and storage time | Chosen with the client |

Every paid step needs an approved price first.

# **11\. Roadmap**

| Stage | Goal | Proof |
| :---- | :---- | :---- |
| **Foundation (done)** | Storefront, assistant, merchant app, safe releases, recovery | Results in section 5 |
| **1\. Open the store** | First customers | Products, policies and legal points approved; a real test order on the client's store |
| **2\. Dependable service** | 99.9% uptime | 30 days measured from outside; one server is stopped and the shop stays open |
| **3\. 100,000 people at once** | Shared database, queues, caching | Repeatable load report |
| **4\. 1M+ people at once** | US and EU regions | One region is switched off in a test; written capacity agreements |
| **5\. More ways to sell** | Subscriptions, company prices, regional markets, expert advice | Own specification and tests for each |

# **12\. Steps to open a store**

| Step | Who | Done when |
| :---- | :---- | :---- |
| Confirm materials, safety, stock and final prices | Client | Each product is approved in writing |
| Name seller, countries, delivery, returns, tax and contact | Client with adviser | Policy pages are final |
| Decide the legal points | Client with adviser | The [launch register](https://github.com/Zahidulislam2222/regenai/blob/main/docs/PRODUCTION-APPLICABILITY.md) is complete |
| Connect the client's Shopify store and inbox | Both | Checks pass with the smallest permissions |
| Approve refund rules and tone of voice | Client | First version signed off |
| Real test order, refund and reply | Both | Shopify and the inbox show exactly one of each |
| Second server and uptime measurement | Maintainer | The shop survives the loss of one server |
| Open for a small group, then for everyone | Both | No serious open problem; rollback ready |

The [client guide](https://github.com/Zahidulislam2222/regenai/blob/main/docs/CLIENT-GUIDE.md) explains responsibilities and common questions in more detail.

# **13\. For developers**

| Folder | Content |
| :---- | :---- |
| **packages/storefront** | Hydrogen storefront, 3D scenes, account pages, tests |
| **packages/app** | Merchant app, database migrations, checkout rules in Rust |
| **packages/ui** | Shared component library with accessible building blocks |
| **services/assistant** | Python assistant, Support Studio, evaluation cases |
| **deploy** | Container and routing files, local two-server test |
| **docs** | Architecture, security, law, scaling, reliability, decisions |
| **.github/workflows** | Tests, scans, screen-reader run, outside check |

Start with npm ci \--ignore-scripts and npm run dev:frontend; no credentials are needed for the design preview. All commands are in the [README](https://github.com/Zahidulislam2222/regenai#readme), the reasons behind each larger choice in the [decision records](https://github.com/Zahidulislam2222/regenai/tree/main/docs/adr).

## **Working rules**

* Acceptance criteria are written before the code.  
* Tests, types, lint and security scans run on every change.  
* A second review by someone or something that did not write the change.  
* The live files are compared with the package before and after each release.  
* Every mistake that slips through gets a new check: [defect log](https://github.com/Zahidulislam2222/regenai/blob/main/DEFECT-LOG.md).

## **What tests found and how it was fixed**

| Found | Fix | Lesson |
| :---- | :---- | :---- |
| Automatic scans passed, but with a screen reader the chat lost the reader's place | Focus and announcements repaired, screen-reader run added | A scan cannot replace real use |
| Shopify's uninstall messages would have gone to a wrong address | Address corrected, proven by a real uninstall | Test the sender's real path, not only the receiver |
| A drafted reply could promise more than the approved refund | The server writes the binding sentence about money | Never let free text define an obligation |
| A restored backup could bring back newer records | Leftover log files are removed first, with a test | A backup counts only after a restore |
| A cart could stay visible after sign-out on a shared computer | Cart is cleared at sign-out, with a test | Test the next user, not only the first |

No customer order was affected, because ordering has not opened yet.

# **14\. History**

Newest first. Earlier editions of this document stay available in its version history.

| Date | Milestone |
| :---- | :---- |
| **22 Dec 2026** | Merchant app on staging, account tools, screen-reader test, backup outside the server, live rollback practice, Claude as direct provider, new public documents |
| **12 Dec 2026** | Assistant release with a route to a person and a second check with the real model |
| **11 Dec 2026** | Real test order, refund and reply; customer sign-in on staging; two unprotected framework addresses closed |
| **8 Oct 2026** | Support assistant and Support Studio released next to the storefront |
| **4 Oct 2026** | Hydrogen storefront with the live Shopify catalog became the main site |
| **3 Oct 2026** | 3D hero made 68% smaller; journal, questions and category pages added |
| **24 Sep 2026** | First public documents on architecture, scaling, uptime, security, privacy and law |
| **22 Sep 2026** | First public release of the design |
| **20 Apr 2026** | Project start: code base, component library, automatic checks |

# **15\. Common questions**

**Can the AI refund someone by mistake?** Not on its own. The server checks the rules, a person approves the exact amount, and one approval pays once.

**Can it handle a very large sale?** The design grows to over a million people at the same time, in measured steps. Each step is tested before it is promised.

**Is it legally compliant?** Software alone cannot be. The controls are prepared; a qualified person confirms them for the actual business.

**Who owns the data?** The client. Each client gets a separate installation and database, and records can be exported or erased.

**Can another team continue the work?** Yes. Setup, decisions, tests and release steps are documented, and a fresh reviewer followed them from an empty folder.

# **16\. Sources**

Official pages used for this edition, checked on 22 December 2026:

* Law: [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng) · [EU AI Act, Article 50](https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act) · [EU consumer rights](https://commission.europa.eu/law/law-topic/consumer-protection-law/consumer-contract-law/consumer-rights-directive_en) · [EU Accessibility Act](https://eur-lex.europa.eu/eli/dir/2019/882/oj/eng) · [EU product safety](https://eur-lex.europa.eu/eli/reg/2023/988/oj/eng) · [FTC health claims](https://www.ftc.gov/business-guidance/resources/health-products-compliance-guidance) · [FDA wellness guidance](https://www.fda.gov/media/90652/download) · [ADA web guidance](https://www.ada.gov/resources/web-guidance/) · [Washington health data](https://www.atg.wa.gov/protecting-washingtonians-personal-health-data-and-privacy)  
* Platforms: [Shopify Storefront API](https://shopify.dev/docs/api/storefront/latest) · [Shopify Functions](https://shopify.dev/docs/api/functions/latest) · [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Cloudflare D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [Claude rate limits](https://platform.claude.com/docs/en/api/rate-limits)  
* Practice: [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Google SRE workbook](https://sre.google/workbook/alerting-on-slos/) · [Web Vitals](https://web.dev/articles/vitals) · [NIST AI risk framework](https://www.nist.gov/itl/ai-risk-management-framework)


