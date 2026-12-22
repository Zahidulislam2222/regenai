# Security model

Updated 2026-12-22. Related: [SECURITY.md](../SECURITY.md) (vulnerability reporting), [ARCHITECTURE.md](ARCHITECTURE.md), [PRIVACY.md](PRIVACY.md).

> **Status:** controls marked **Verified** were checked on the date shown. Controls marked **Planned** or **Gap** are not in place. Passing a scanner is not a security certification, and no third-party audit or penetration test has been performed.

## 1. What is being protected

| Asset | Why it matters |
|---|---|
| Buyer payment data | Highest impact — **never enters RegenAI systems**; handled only by Shopify-hosted checkout |
| Buyer personal and health-related data (accounts, recovery-finder answers, health flags) | Privacy law exposure; potential special-category data |
| Merchant OAuth access tokens | Grant API access to a Shopify store |
| Merchant app data (review queue, sessions) | Business data, cross-tenant leakage risk |
| Shopify, Cloudflare and GitHub credentials | Full control of infrastructure and deployments |
| Integrity of the storefront code and supply chain | Tampered scripts could skim data or deface the store |

## 2. Threat model (STRIDE summary)

| Threat | Example against RegenAI | Primary controls |
|---|---|---|
| **Spoofing** | Forged OAuth callback or forged Shopify webhook | OAuth and local webhook raw-body HMAC verification; OAuth `state` check; shop-domain validation. Staging checks passed 2026-12-22; a real uninstall message from Shopify was accepted the same day |
| **Tampering** | Injected script on the storefront; poisoned dependency | Strict Content Security Policy; no third-party scripts; lockfile + Dependabot + SBOM; CodeQL; branch protection |
| **Repudiation** | Merchant disputes an approval in the review queue | Schema has reviewer ID and timestamp columns; decision recording and audit logging planned |
| **Information disclosure** | Cached personalised page served to another buyer; one merchant reading another's data; secrets in logs or Git | Public-only cache policy with isolation tests; shop-bound queries verified on staging — see §4; log redaction; secret scanning |
| **Denial of service** | Traffic flood or expensive query abuse | Cloudflare proxy; bounded request methods and body sizes; assistant rate, size and budget limits; storefront load shedding (planned) |
| **Elevation of privilege** | Unauthenticated access to merchant admin routes | Per-request opaque session, verified on staging — see §4 |

## 3. Controls in place

| Control | Where | Status |
|---|---|---|
| Card data never handled — Shopify-hosted checkout only; Shopify is certified PCI DSS Level 1 ([Shopify](https://www.shopify.com/security/pci-compliant)) | Architecture | **By design** |
| Security headers on live frontend: CSP (`default-src 'self'`, no inline scripts, `frame-ancestors 'none'`, `connect-src 'self'`), `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Resource-Policy` | `deploy/frontend/nginx.conf` | **Verified** on the static release 2026-09-24; the Hydrogen pages and the assistant have their own policies, checked with each release |
| No third-party scripts, analytics or trackers on the live frontend | Frontend build | **Verified** at release 2026-09-22 (no unexpected external requests in Chrome) |
| Container hardening: non-root, read-only filesystem, dropped capabilities, resource limits, loopback-only port behind Caddy | `deploy/frontend/compose.yaml` | **Verified** at release 2026-09-22 |
| Only `GET`/`HEAD` accepted by the static frontend; dotfiles and unknown assets not served | `deploy/frontend/nginx.conf` | **Verified** at release (22 route cases + `POST` → 405) |
| Minimal access logging (status and method only; no IPs, query strings or referrers written by Nginx) | `deploy/frontend/nginx.conf` | **Verified** in configuration |
| OAuth callback: shop-domain validation, `state` check, HMAC verification | `packages/app/app/routes/auth.callback.tsx` | **Verified on staging** 2026-12-22 |
| Secrets kept out of Git: `.gitignore` rules and gitleaks in CI | `.gitignore`, `.github/workflows/secret-scan.yml` | **Verified** — scanned on every commit and pull request |
| Static analysis (CodeQL), SBOM (Syft/CycloneDX), Dependabot weekly updates | `.github/` | **Configured** |
| `main` branch protection: pull request + 1 approving review, linear history, no force-push, no deletion, conversation resolution | GitHub settings | **Verified** via GitHub API 2026-09-24 |
| Server-side logger that redacts private values; public-only bounded cache | `packages/storefront/app/lib/` | **Live** in the Hydrogen container; unit and release checks exist |

## 4. Known gaps and release blockers

These are tracked openly. The merchant app is verified on staging and is offered to real merchants only after the open rows below are closed and an outside security test has passed. An older version of the app is switched off; its public addresses have been disabled since 2026-10-04.

| ID | Gap | Severity | Required fix |
|---|---|---|---|
| SEC-01 | Merchant tokens must be stored encrypted | **Verified on staging** 2026-12-22 | Tokens are encrypted for one shop with a staging-only key. A real installation stored one token and the real uninstall removed it together with both sessions |
| SEC-02 | Per-request authentication and shop scoping | **Verified on staging** 2026-12-22 | Over HTTPS, missing and forged sessions got 401; with two test shops, neither could list, read, export or resolve the other's records, and a cross-site form was refused. The older version stays switched off |
| SEC-03 | OAuth `state` replay | **Verified on staging** 2026-12-22 | Wrong signature, another browser, another shop and a replayed state were all refused over HTTPS; the state is consumed by one `DELETE ... RETURNING` |
| SEC-04 | Staging isolated from production data | **Verified** for staging 2026-12-22 | Staging has its own D1 database and its own secrets, and a test rejects a shared database ID. Preview still has no binding and fails closed |
| SEC-05 | HSTS response-header gap | Observed resolved for main/staging | Public HTTPS HEAD checks on 2026-10-04 returned `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` on both frontend hosts. The wider domain/subdomain TLS policy has not been audited. |
| SEC-06 | Dependency advisories | High in development tools only | 2026-12-22: 0 critical, and 0 of any severity with `--omit=dev`; CI fails on any runtime advisory. 46 advisories remain in development tools, which the storefront image no longer contains |
| SEC-07 | Some CI jobs mask failures (`continue-on-error`, `\|\| true`) | Low, repaired except screenshots | The product-text guard, GraphQL contract and load workflows now fail when they should. Screenshot comparison (Percy) is switched off and shows as skipped, so visual changes are checked by eye. |
| SEC-08 | Webhook lifecycle | Mostly verified on staging 2026-12-22 | Signed uninstall and privacy requests act once and only on their own shop; changed and mismatched messages are refused. Shopify's own uninstall message was accepted and removed the key and sessions. Still to see: Shopify's own privacy message. Finding missed messages is not built |
| SEC-09 | No rate limiting, audit log or admin MFA enforcement in the merchant app | Planned | Implement per OWASP ASVS Level 2 mapping |

## 5. Security programme — planned

- **Standard:** controls mapped to [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) Level 2, version pinned.
- **Testing:** negative authorization and tenant-isolation tests; CSRF/XSS/SSRF/injection tests; DAST (OWASP ZAP) against staging; dependency and secret scanning on every pull request.
- **Secrets:** stored only in the environment/secret store; rotation procedure per secret; no secrets in logs, URLs or client bundles.
- **Supply chain:** pinned lockfile, SBOM per release, container images pinned by digest, Dependabot with grouped updates.
- **Review:** independent review of every security-relevant change; external penetration test before any real-merchant launch.

## 6. Python assistant threat and control map

| Threat | Implemented boundary | Remaining operational requirement |
|---|---|---|
| Owner impersonation / unsafe mutation | Distinct credentials, secure sessions, origin checks and version-bound approvals | Client credential rotation, delegated-access policy and role review |
| Cross-workspace data leakage | Server-derived workspace scoping and encrypted record payloads; negative tests | Shared multi-client authorization is not implemented; separate deployments/databases today |
| Prompt injection in tickets, images or web pages | Untrusted context, deterministic eligibility and exact human approval; the model never writes what a customer is told about a refund: a maintained sentence with the approved amount is sent after the refund succeeds; MCP recommendation tools cannot execute refunds | Adversarial evaluation across supported channels/languages and client policies |
| Financial/email duplication | Transactional claim/order lock, validated receipt and ambiguity quarantine | One real refund and reply verified; a crash in the middle of a real provider call is tested with simulated answers |
| Cost abuse / storage exhaustion | Transactional budgets, bounded records/jobs/body/context and public write limits | Distributed per-tenant admission and provider quota enforcement before scale |
| URL abuse / private-network access | HTTPS allowlist and bounded retrieval; configuration/security regressions | Recheck all redirects, deployment egress and new connector endpoints |
| Secret/data exposure | Server-only credentials, encrypted connection records, redacted responses and ignored recovery files | Full vendor/host log-retention review, key rotation and independent assessment |

Current storefront/support headers are checked on their live paths; the older static Nginx header table is historical evidence. Hydrogen SSR has its own CSP requirements and assistant pages have a separate strict policy. Do not copy the static no-inline-script assumption onto streamed SSR. Assistant responses use private/no-store/no-transform headers. Containers are non-root, read-only, capability restricted and loopback bound; the assistant alone has its durable data mount.

The scan hook and pre-commit layers remain active. Python CI adds pytest, Ruff, mypy, Bandit and wheel build without paid API secrets; secret scanning remains a separate workflow. Optional Workers deployment requires manual dispatch plus explicit opt-in/confirmation. Main requires one approving review; local independent review does not remove GitHub's review requirement.

No third-party penetration test, blanket security certification or full dependency-remediation claim is made. The existing development-tool advisories and merchant remote gates remain recorded above. Map future controls to a pinned [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) version and evaluate model risks using [NIST AI RMF](https://www.nist.gov/itl/ai-risk-management-framework).

## 7. Scan results

Every pull request runs secret scanning, CodeQL, Bandit and a software inventory. Two CodeQL alerts of the type `js/file-access-to-http` stay open on purpose: they concern the maintenance scripts that send the store's own product texts to Shopify over HTTPS. An independent review classed them as intended behavior. The rule stays switched on so that new cases are seen.
