# Law and compliance

Updated 2026-12-22. Law checked on the same day, mostly on official pages. **This is an engineering overview, not legal advice.** A qualified person has to confirm what applies to the actual business, products, countries and data. Decisions still to take are in the [launch register](PRODUCTION-APPLICABILITY.md).

**Status words here:** *Ready* means the control is built and checked. *Before launch* means it must be done before the first real sale or customer record.

## Summary

| Area | Ready | Before launch |
|---|---|---|
| Privacy | Encrypted records, erase and export, data inventory, no trackers | Legal basis, processor contracts, retention periods, final notice |
| AI | Chat says it is AI before the first message; a person approves every refund | Roles under the EU AI Act; wording checked by a lawyer |
| Selling | Card data stays with Shopify; honest availability texts | Seller details, returns, EU withdrawal function, tax |
| Products | Automatic check against medical promises in the maintained texts | Evidence and safety file for each product |
| Accessibility | WCAG 2.2 AA as target, automatic scans, screen-reader run | Test by people with disabilities; formal assessment |

## European Union

| Rule | What it asks today | RegenAI |
|---|---|---|
| [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng) | Legal basis, information, rights, contracts with processors, security. Health data needs explicit consent or another exception. A breach that is a risk to people is reported within 72 hours where feasible | Ready: encryption, erase, export, minimal data. Finder answers are never stored. Before launch: legal basis, contracts, retention, notice |
| [AI Act, Article 50](https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act), in force 2 August 2026 | People must know from the first contact that they are talking to AI; a line in the terms is not enough | Ready: shown before the first message. High-risk duties start on 2 December 2027 and 2 August 2028; whether any apply is a launch decision |
| [Consumer rights](https://europa.eu/youreurope/business/selling-in-eu/selling-goods-services/ecommerce-distance-selling/index_en.htm) | 14 days to withdraw, clear prices and seller details | Before launch: final terms and returns process |
| [Withdrawal function](https://commission.europa.eu/law/law-topic/consumer-protection-law/consumer-contract-law/consumer-rights-directive_en), since 19 June 2026 | An easy online button to withdraw from a contract, with a confirmation of receipt | Before launch in the EU: not built yet |
| [Price reductions](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52021XC1229(06)) | A discount must show the lowest price of the last 30 days | Before the first discount. No discount claims are shown today |
| [Product safety, GPSR](https://eur-lex.europa.eu/eli/reg/2023/988/oj/eng), since 13 December 2024 | A responsible person in the EU, shown with contact details in the offer | Before launch: supplied by the client |
| [Sustainability claims](https://commission.europa.eu/topics/consumers/consumer-rights-and-complaints/sustainable-consumption_en), since 27 September 2026 | No vague "green" claims; notice about the legal guarantee | No such claims today; guarantee notice before launch |
| [European Accessibility Act](https://eur-lex.europa.eu/eli/dir/2019/882/oj/eng), since 28 June 2025 | Accessible online shops. Service companies with fewer than 10 people and up to €2 million a year are exempt | WCAG 2.2 AA target; duty or exemption is a launch decision |

## United States

| Rule | What it asks today | RegenAI |
|---|---|---|
| [FTC health claims](https://www.ftc.gov/business-guidance/resources/health-products-compliance-guidance) | Strong scientific evidence for every health benefit, also when only implied | Ready: automatic check of the maintained texts. Before launch: evidence for each product |
| [FDA wellness guidance](https://www.fda.gov/media/90652/download), January 2026, and [21 CFR 890.5660](https://www.ecfr.gov/current/title-21/chapter-I/subchapter-H/part-890/subpart-F/section-890.5660) | Low-risk wellness products without treatment claims are treated lightly. A massager sold for medical use, such as relieving muscle pain, is a Class I device | No treatment claims. Before launch: classification of each product |
| [Reviews rule](https://www.ftc.gov/business-guidance/resources/consumer-reviews-testimonials-rule-questions-answers), since October 2024 | No fake, bought or hidden insider reviews | No reviews are shown |
| State privacy laws, about 20 in force | Notice, access, deletion, opt-out. At least 12 states require shops they cover to respect the browser's opt-out signal ([list](https://cppa.ca.gov/meetings/materials/20260806_07_02.pdf)) | No trackers and no sale of data. Before launch: which states apply |
| [Washington health data act](https://www.atg.wa.gov/protecting-washingtonians-personal-health-data-and-privacy) | Consent before collecting health data, also for small businesses | Finder answers stay in the browser. Health labels for checkout rules need this review first |
| [California privacy rules](https://cppa.ca.gov/announcements/2025/20250923.html) | Risk assessments since January 2026; rules on automated decisions from January 2027 | A person decides on refunds. Before launch: does the business fall under it |
| Chatbot disclosure, for example [Maine](https://legislature.maine.gov/statutes/10/title10ch241sec0.html) and [Utah](https://le.utah.gov/xcode/Title13/Chapter77/C13-77-S103_2025050720250507.html) | Say clearly that a bot is a bot | Ready, same notice as for the EU |
| [ADA](https://www.ada.gov/resources/web-guidance/) | Applies to business websites; no fixed technical standard for private shops, WCAG is the usual guide | WCAG 2.2 AA target |
| [CAN-SPAM](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business) and [TCPA](https://www.govinfo.gov/content/pkg/FR-2026-10-26/html/2026-21821.htm) | Opt-out for marketing, honored within 10 working days | No marketing is sent |
| [FTC breach rule](https://www.ftc.gov/business-guidance/resources/health-breach-notification-rule-basics-business) and [HIPAA](https://www.hhs.gov/hipaa/for-professionals/covered-entities/index.html) | Health apps, connected devices, healthcare providers and their partners | Probably not a normal shop; confirm before storing any health data |

The FTC "click to cancel" rule is not in force: a court struck it down in July 2025. State rules on subscriptions still matter if subscriptions are added.

## Payments

Checkout is designed to run on Shopify, which states that its platform is [certified for PCI DSS Level 1](https://www.shopify.com/security/pci-compliant). RegenAI never receives card data. The merchant still answers the questionnaire of its payment provider; a shop that sends buyers to a hosted payment page has the smallest scope ([PCI council](https://www.pcisecuritystandards.org/faqs/1588/)).

## Working rules

1. No customer data is used before purpose, legal basis, contracts and retention are written down.
2. No product promise is published without evidence on file.
3. The assistant never diagnoses, treats or decides alone about money. Questions about health go to a person.
4. After an incident the facts are preserved, a named person decides which deadlines apply, and people are informed as the law requires. The process is in [RELIABILITY.md](RELIABILITY.md#6-incident-response).
5. This page is checked again when a country, product, provider or kind of data changes, and at least every six months.

## What could not be confirmed

- Whether the newest version of the European accessibility standard, EN 301 549 V4.1.1 with WCAG 2.2, is already the official reference.
- The current text of California's chatbot laws; the official site refused automatic access.
- The exact number of state privacy laws in force; no official list exists.
- EU rules on medical devices and UK law were not checked. They matter if a product claims to relieve pain or is sold in the UK.
- Some EU and US pages could be read only in extracts.
