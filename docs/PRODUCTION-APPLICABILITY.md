# Production applicability register

Updated 2026-12-22. This register combines current engineering facts and unresolved business/legal decisions. Public ordering is closed, while the assistant processes supplied chat/support information. Legal duties depend on actual activity and data, not the project label. Keep an applicability rationale, accountable person, dated source check, implementation evidence and re-review trigger for each row.

## Register

| ID / area | Current evidence | Status | Required launch decision and proof | Accountable role | Re-review trigger |
|---|---|---|---|---|---|
| PA-01 — visitor data and consent | No analytics, and the setting that would start it is refused; chat, account and backup data are listed in [PRIVACY.md](PRIVACY.md); provider record in [ASSISTANT-DATA-HANDLING.md](ASSISTANT-DATA-HANDLING.md) | Blocks launch | Actual data/vendor inventory, lawful basis/notice, required consent/choice, logs and transfer review; validate reject/withdraw where needed | Client privacy owner and engineer | New vendor, purpose, audience or tracking |
| PA-02 — finder/health inference | The finder keeps its answers in page memory; no health profile is stored, sent to a model or logged | Blocks any storing of health answers | Classify actual questions/inferences/linkage; avoid sensitive telemetry; review any storage, AI transfer, health flags and legal conditions | Product/privacy/security owners | New fields, persistence or medical/sensitive use |
| PA-03 — accessibility | axe scans of every public route on desktop and mobile, 400% zoom, keyboard and reduced-motion checks pass; the shopping journey was read with NVDA by script, not yet by a daily screen-reader user | Blocks launch | Applicable duty/exemption decision, complete journey review, contrast/reflow/error/announcement checks and dated limitations | Accessibility and legal owners | UI changes and commerce activation |
| PA-04 — product claims and reviews | Six owned concept products; ordering closed; a CI check refuses medical and customer-result claims in the listed content files | Blocks launch | Actual merchandise, provenance, claims/net-impression substantiation, classification, safety/labeling and endorsement evidence | Product/claims owner and qualified reviewer | Product/claim/market change |
| PA-05 — checkout/payment | Development-store order #1001 completed through Shopify checkout with the test gateway and refunded once; public ordering closed | Blocks live payment | Merchant/payment-mode decision; eligible activation and complete development-store order proof; PCI/seller review before live payment | Store owner and commerce engineer | Payment/store/environment change |
| PA-06 — jurisdiction and seller duties | No verified real-sales business facts | Blocks launch | Seller identity, countries/states, taxes, price/delivery/returns/subscriptions, product restrictions and qualified review | Merchant/legal/tax owners | New offer, product or market |
| PA-07 — security and privacy claims | Runtime packages have no known advisories; independent reviews of the recovery and account work, all findings fixed; no outside security assessment | Blocks launch | Independent security assessment, vendor/retention/rights review, incident process and precise public claims | Security/privacy owners | Material release or exposure |
| PA-08 — AI transparency and evaluation | The assistant says it is AI; refunds need owner approval; offline evaluation in CI; real-model evaluation met its thresholds on 2026-12-12 with Claude reached through OpenRouter | Blocks real customer use | Provider/deployer classification, transparency, relevant decision rights, prompt-injection/quality evaluation and policy ownership | Client AI/product owner and counsel | Model, use case, jurisdiction or decision impact |
| PA-09 — inbox and protected order data | One refund and one reply on a test order; order access granted for the test store; the Gmail grant expires every seven days until Google verifies the app | Blocks real customer use | Authorized data access, scopes, protected-data permission, Google consent strategy, actual matching/refund/reply proof and client agreements | Store/inbox owner and implementation engineer | Revocation, consent/scopes or workflow change |
| PA-10 — uptime and operational promises | Encrypted backups, restore, rollback drill and an outside check are described in [RELIABILITY.md](RELIABILITY.md); one host; no 30-day result yet | Blocks any uptime promise | Monitoring, measured SLOs, recovery/rollback, staffing, budgets and contractual service terms | Operations and business owners | New SLA, workload or infrastructure |

No row is resolved: each one blocks the step named in its status until the owner of that row decides. All merchant-specific legal decisions remain unresolved until the responsible owner supplies the actual business facts and qualified review. Locally tested controls can support a decision but cannot make that decision alone. A row is non-applicable only with a written factual rationale; unknown does not mean non-applicable.

## Official sources and evidence

| Rows | Reference |
|---|---|
| PA-01/02/07 | [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng), [California privacy guidance](https://oag.ca.gov/privacy/ccpa), [FTC health breach rule](https://www.ftc.gov/legal-library/browse/rules/health-breach-notification-rule), [HIPAA roles](https://www.hhs.gov/hipaa/for-professionals/covered-entities/index.html) |
| PA-03 | [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/); [project accessibility evidence](ACCESSIBILITY.md) |
| PA-04 | [FTC health claims](https://www.ftc.gov/business-guidance/resources/health-products-compliance-guidance), [FDA intended use](https://www.fda.gov/medical-devices/classify-your-medical-device/how-determine-if-your-product-medical-device) |
| PA-05/06 | [Shopify payment security](https://www.shopify.com/security/pci-compliant), [EU consumer contracts](https://commission.europa.eu/law/law-topic/consumer-protection-law/consumer-contract-law_en) |
| PA-08 | [EU AI transparency guidance](https://digital-strategy.ec.europa.eu/en/library/guidelines-transparency-obligations-providers-and-deployers-ai-systems), [NIST AI RMF](https://www.nist.gov/itl/ai-risk-management-framework) |
| PA-09 | [Google OAuth expiry](https://developers.google.com/identity/protocols/oauth2#expiration), [Shopify limits](https://shopify.dev/docs/api/usage/limits), [operator guide](ASSISTANT.md) |
| PA-10 | [Reliability objectives](RELIABILITY.md), [capacity plan](SCALABILITY.md), [SRE SLOs](https://sre.google/workbook/implementing-slos/) |

Sources were researched for this publication on 2026-10-08; recheck current text and jurisdiction-specific law before activation. The GDPR official page's automated browser response prevented full text retrieval in this session; its link is a law reference, not a claim of article-by-article legal validation.

## Review record required per activation

Record the feature and release, actual seller/client role, affected jurisdictions/data, applicable or non-applicable rationale, named reviewer, source/date, contract/policy decisions, gate results, remaining limits and next review. Keep client identities and confidential evidence in private client records; public summaries contain scrubbed outcomes only.
