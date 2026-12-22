# Client guide

Updated 2026-12-22. For a store owner who is considering or running RegenAI. No technical knowledge needed. Exact evidence is in [EVIDENCE.md](EVIDENCE.md).

## What it does for a store

| Need | What RegenAI provides |
|---|---|
| A store that stands out | A fast storefront with interactive 3D products, search, comparison and a product finder, on top of a normal Shopify catalog |
| Fewer repetitive support tickets | An assistant that answers from the store's own catalog and rules, in several languages, and can look at a photo of a damaged item |
| No surprise refunds | The assistant only recommends. A person approves the exact amount and reply, and one approval can pay once |
| A clear record | Every recommendation, approval and result is stored and can be exported |
| Safer checkout | Rules inside Shopify's checkout can stop unsafe product combinations and hide unsuitable delivery options |
| Customer self-service | Orders, addresses, profile and a data download after sign-in |

![Support Studio on a desktop screen and a product page on a phone.](images/storefront-and-studio.jpg)

## Who is responsible for what

| Area | Client | RegenAI maintainer | Provider |
|---|---|---|---|
| Products, prices, stock, delivery | Decides and confirms | Shows the Shopify data | Shopify stores it |
| Payment and card data | Chooses the payment provider | Never receives card data | Shopify checkout |
| Refund rules and tone of voice | Approves every version | Sets up and tests | |
| Approving refunds and replies | A named person | Provides the approval screen | |
| Legal texts, taxes, seller identity | Supplies, with qualified advice | Publishes them | |
| Hosting, updates, backups, monitoring | Approves costs | Operates and reports | Server, Cloudflare |
| AI answers | Reviews samples | Tests, limits and corrects | Anthropic; OpenRouter as backup |

## Steps to open the store

Today public ordering is closed and there is no stock. Refunds and outgoing email are switched off on the live site, customer accounts and the merchant app run in the test environment, and one server carries the storefront and the assistant. Each step needs the result in the last column before the next one starts.

| # | Step | Who | Done when |
|---|---|---|---|
| 1 | Confirm products: materials, safety, stock, final prices | Client | Written product approval; no medical claim without proof |
| 2 | Name the seller, countries, delivery, returns, taxes and support contact | Client with adviser | Final policy pages approved |
| 3 | Decide the legal points in the [launch register](PRODUCTION-APPLICABILITY.md) | Client with adviser | Every row has a decision, a name and a date |
| 4 | Connect the client's own Shopify store and inbox | Client and maintainer | Read checks pass with the smallest permissions |
| 5 | Import refund rules and approve them | Client | Active version signed off |
| 6 | Place a real test order, refund it and send one reply | Both | Shopify and the inbox show exactly one of each |
| 7 | Add a second server and start uptime measurement | Maintainer, cost approved by client | One server can stop without closing the store |
| 8 | Open ordering for a small group, then for everyone | Both | No open serious problem; rollback ready |

Steps 1 to 3 usually decide the date, because they depend on the business and not on the software.

## What it costs to run

No fixed price is given here, because plans change and depend on traffic. These are the parts of a monthly bill:

| Part | Grows with | Control |
|---|---|---|
| Shopify plan and payment fees | Sales and features. Custom checkout rules need Shopify Plus on a live store | Client's contract with Shopify |
| Server and CDN | Traffic and the number of servers | Added step by step, see [SCALABILITY.md](SCALABILITY.md#decision-register-for-paid-growth) |
| AI answers | Number and length of conversations | Daily and total spending limits in the service; it stops instead of overspending |
| Email, monitoring, backups | Volume and how long data is kept | Chosen with the client |

In the measured check of 2026-12-22, 26 assistant questions cost $0.14 in total.

## Questions clients ask

**Can the AI refund a customer by mistake?** Not on its own. The server checks the rules, a person approves the exact amount, and an unclear result is held for a person instead of being tried again.

**What happens if the AI provider is down?** If the first provider reports an error or cannot be reached, a second one answers. A request that was sent and then timed out is not sent again; the visitor gets a clear message and a way to reach a person. The shop keeps working.

**Who sees customer data?** It is listed field by field in [PRIVACY.md](PRIVACY.md). Records are encrypted, and each client gets a separate installation and database.

**Can it handle a very large sale?** The design is made to grow to over a million people at the same time, step by step. Each step is measured before it is promised: [SCALABILITY.md](SCALABILITY.md).

**What if an update goes wrong?** The previous version is kept ready. Going back took 45 seconds in a practice run on the live site.

**Is it legally compliant?** Software alone cannot be. The controls are prepared, and a qualified person must confirm them for the actual business: [COMPLIANCE.md](COMPLIANCE.md).
