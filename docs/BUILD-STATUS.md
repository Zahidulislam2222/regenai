# Build status

Updated 2026-12-22. Newest first. Each result with its source, check and limits is in [EVIDENCE.md](EVIDENCE.md); what comes next is in [ROADMAP.md](ROADMAP.md).

## Current state

| Area | State | Last result |
|---|---|---|
| Storefront | Live | 257 tests pass, one Windows-only skip. All public pages pass the automatic WCAG 2.2 A/AA scan on desktop and mobile |
| Support assistant | Live | 297 tests, types, lint and security scan pass. Claude answers first through Anthropic, OpenRouter is the backup |
| Refund and email reply | Verified, switched off on the live site | One refund and one reply on a test order; a second approval was refused |
| Customer accounts | Verified on staging | Sign-in, orders, addresses, profile, data download, sign-out |
| Merchant app | Verified on staging | Real install, real uninstall; one shop could not read or change another shop's data |
| Checkout rules | Two verified, one built | Product-combination block and delivery rule worked in Shopify's checkout. Company prices are built and need Shopify Plus |
| Releases | Live | Every released file is compared with the package; rollback takes 45 seconds |
| Backup | Live | Encrypted copy every 15 minutes; one a day outside the server with an automatic test restore |
| Public ordering | Not open yet | Waits for product, stock and business approval: [client guide](CLIENT-GUIDE.md#steps-to-open-the-store) |

## Before and after

How the project changed between its October release and today.

| Area | Before (October 2026) | After (22 December 2026) |
|---|---|---|
| Refund and reply | Designed, no real run | One real refund of $149.00 in Shopify test mode and one real reply, each after one approval |
| AI provider | One provider, reached through a broker | Claude directly, second provider as backup, both limited by the service's own budget |
| Answer quality | Two single checks | 72 offline cases on every change, 26 questions to the real model, written pass limits |
| Text from customers and web pages | Sent to the model marked as verified | Kept apart and marked as untrusted; the server decides every action |
| Customer accounts | Sign-in page only | Orders, addresses, profile, data download, sign-out |
| Merchant app | Local only | Own staging server and database, real install and uninstall |
| Checkout rules | Uploaded, never run in a store | Two rules proven in Shopify's checkout |
| Screen reader | Automatic scans only | Real NVDA run; four faults found, fixed and released |
| Backup and recovery | One manual restore test | Copy every 15 minutes, daily copy elsewhere, automatic test restore |
| Rollback | Written, never tried | 45 seconds on the live site, 5 seconds without a shop page |
| Outside monitoring | None | Check from outside with one alert per outage, tested by email; its automatic schedule is the open point below |
| Runtime packages with known advisories | Several, some rated high | 0 |
| Tests | 184 JavaScript, 86 Python | 257 storefront, 30 merchant app, 297 Python, and more for scripts and rules |

## Open points

- **Uptime:** the check was started by hand so far. Its automatic schedule had not begun by the evening of 22 December 2026, and the 30-day measurement starts with its first run. Tracked in [RELIABILITY.md](RELIABILITY.md#8-current-status).
- **Inbox:** the Gmail permission of the live assistant ran out around 19 December 2026. No mail is imported until it is renewed; permanent access needs Google's verification.
- **Capacity:** the highest measured load is a small local run. The path to 1M+ is a plan with tests at each step.
- **Legal review:** controls are prepared; the decisions need the client's facts and a qualified person.
- **Not built, by the owner's decision:** discount-stacking rule, company sales, regional markets, subscriptions, checkout extensions, affiliate and consultation features, AI ranking, vector search and reporting.
- **Not seen yet:** a privacy message sent by Shopify itself, which follows about 48 hours after an uninstall. Signed samples pass.

## Milestones

| Date | What was finished |
|---|---|
| 2026-12-22 | Merchant app on staging; customer account tools; recommendations by maintained rules; screen-reader test; off-server backup; live rollback drill; local load test with two storefront copies; fresh-reader handover test; Claude as direct provider |
| 2026-12-12 | Assistant release with contact route to a person, clear handling of refused questions and a second real-model check. Independent review: approved with small follow-ups |
| 2026-12-11 | Real test order, refund and reply; customer sign-in on staging; storefront release that closed two unprotected Shopify relay addresses |
| 2026-10-15 | Full check of the released files, restore test of the assistant database |
| 2026-10-08 | Support assistant and Support Studio released next to the storefront |
| 2026-10-04 | Hydrogen storefront with the live Shopify catalog became the main site |
| 2026-10-03 | 3D hero made 68% smaller and cached; journal, FAQ and category pages added |
| 2026-09-22 | First public release of the design |
| 2026-04-20 | Project start: monorepo, component library, continuous checks |

The full text of each earlier status report is kept in the [repository history](https://github.com/Zahidulislam2222/regenai/blob/4c80533/docs/BUILD-STATUS.md).
