# Changelog

All notable changes to RegenAI documented here. Follows [Keep a Changelog](https://keepachangelog.com/) format.

## [Unreleased]

### 2026-12-22 — public documents and website texts

- New [client guide](CLIENT-GUIDE.md); rewritten README files, status page, roadmap and law overview.
- Law and provider limits checked again. New since October: EU withdrawal function, new AI Act dates, updated Shopify, Cloudflare and Claude limits.
- Website texts on availability, prices and terms are shorter and clearer. Ordering is still shown as closed.
- Internal working notes removed from the public documents.

### Added — December 2026

- Refund and reply after one approval, verified on a real test order; unclear results are held for a person.
- Claude directly through Anthropic as first AI provider, OpenRouter as backup.
- Evaluation set for the assistant with written pass limits, run on every change.
- Customer accounts on staging: orders, addresses, profile, data download, sign-out.
- Merchant app on its own staging server and database, with real install and uninstall.
- Checkout rules verified in Shopify's checkout: product-combination block and delivery rule.
- Recommendations by maintained rules, and a route from the chat to a person.
- Encrypted backups every 15 minutes, a daily copy outside the server, automatic test restore.
- Outside check with one alert per outage; screen-reader test with NVDA; local load test with two storefront copies.

### Fixed — December 2026

- Two framework addresses relayed requests to Shopify without protection; both are closed.
- A signed-in customer's cart could stay visible to the next person on the same browser.
- Shopify's uninstall message ended in a 404 because of a short address.
- The chat lost a screen-reader user's place, and the finder changed without an announcement.
- Runtime packages with known advisories were updated; none is left.
- Every mistake that slipped through is listed with its new check in the [defect log](../DEFECT-LOG.md).

### Changed — 2026-10-08

- Reconciled all repository README files with the live Hydrogen/Python application and connected Shopify/Gmail read boundaries.
- Extended capacity, reliability, privacy and legal plans for the assistant, shared storage/queues, provider admission and future 1M+ active-user workloads.
- Added a combined release/recovery procedure and Python source CI. Optional Workers production deployment now requires dispatch, opt-in and confirmation.
- Fixed full-checkout Python package discovery and added wheel-content verification. Added failing-before workflow regressions; no extra paid inference or new infrastructure is part of publication.
- Deployed both locally rebuilt services with verified source/image/configuration/routing parity, public HTTP/UI checks and restart recovery. Published source CI records fourteen successful checks and three expected opt-in skips; two reviewed catalog-transfer alerts remain open.
- Refreshed the technical overview and its PDF.

### Added — 2026-09-24
- Public documentation set: `docs/ARCHITECTURE.md`, `docs/RELIABILITY.md` (99.9% availability target, 99.0% floor, SLIs, error budget, DR, incident response), `docs/SECURITY-MODEL.md` (threat model, controls, known gaps), `docs/PRIVACY.md`, `docs/COMPLIANCE.md`, `docs/ACCESSIBILITY.md`, `docs/README.md` index.
- Rewritten `docs/SCALABILITY.md`: capacity model for 10k / 100k / 1M+ concurrent sessions with provider limits verified against official Shopify and Cloudflare documentation.
- Root `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`; GitHub issue templates and pull-request template.
- READMEs for the merchant app (`packages/app`) and Shopify Functions (`packages/app/extensions`).

### Changed — 2026-09-24
- Root, storefront and design-system READMEs rewritten to match the current code and evidence (storefront README previously contained the stock Hydrogen template; design-system README overstated npm publication, Storybook coverage and RTL support).
- Availability objective raised from 99.0% to a 99.9% target with a 99.0% floor.
- Roadmap restructured into milestones and phases for public readers.

### Fixed — 2026-09-24
- `packages/app/Cargo.toml` comment stated a ~1.5 MB Function size cap; Shopify's documented limit is 256 kB.
- `packages/app/package.json` description no longer lists features that do not exist yet.

## [0.1.0] — Foundation — 2026-04-20

### Added
- Monorepo (npm workspaces) with `packages/storefront/` (Hydrogen 2026.4.0) + `packages/ui/` (`@regenai/ui` design system).
- Root: `package.json`, `.gitignore`, `.gitattributes` (LF norm), `.editorconfig`, `.nvmrc` (Node 20.18.0), LICENSE (MIT + Content exclusion), README.
- Hydrogen scaffold: React Router 7.12 + Tailwind v4 CSS-first + TypeScript strict + i18n subfolder markets (en/es/fr/de/ar).
- Tailwind v4 `@theme` block with 50+ brand tokens mirrored from `docs/design-system/brand-tokens.json`.
- `app/lib/theme-provider.tsx` — light/dark/high-contrast/system modes with localStorage persistence + live `matchMedia` tracking.
- `app/lib/tokens.ts` + `@regenai/ui/tokens` — typed token surface for React.
- `app/lib/utils.ts` — `cn()` (clsx + tailwind-merge), `focusRing`, `srOnly`, `assertDefined`.
- `app/lib/motion.tsx` — `FadeIn`, `SlideUp`, `Stagger`, `StaggerItem` respecting `useReducedMotion()`.
- shadcn/ui configured via `components.json`; 12 Radix primitives as real deps.
- CSP via Hydrogen `createContentSecurityPolicy` + extra security headers (HSTS, Referrer-Policy, X-Content-Type-Options, X-Frame-Options, X-DNS-Prefetch-Control, Permissions-Policy).
- Skip-link + `<main id="main-content">` for WCAG 2.2 AA.
- `@regenai/ui@0.1.0` — 15 components (Button, Input, Select, Checkbox, Radio, Card, Badge, Icon, Dialog, Drawer, Accordion, Tabs, Tooltip, Toast, Popover) with Storybook stories + a11y addon config + Framer Motion wrappers.
- 16 GitHub Actions workflows: lint, test-unit, test-e2e, test-a11y, test-visual (Percy), test-contract, test-load, lighthouse-ci, sast (CodeQL), dast (ZAP), sbom (Syft), secret-scan (gitleaks), compliance-lint, deploy-preview, deploy-staging, deploy-production (with environment reviewer gate).
- Dependabot config — weekly, vendor-grouped (Hydrogen / React / Tailwind / Radix / testing / linting / security / fonts).
- Sentry client code; `@sentry/react` + `web-vitals` wired via `app/lib/sentry.client.ts` with PII scrubbing.
- Test configs: `playwright.config.ts`, `vitest.config.ts`, `tests/setup.ts`, smoke tests for home + tokens + a11y (WCAG 2.2 AA).
- BrandedHeader (sticky, 6-item nav, 5-locale switcher, cart count, mobile drawer) + BrandedFooter (trust strip + 4 link columns + newsletter + FDA disclaimer) + AnnouncementBar (dismissible, localStorage-cookied, 3 tone variants).
- Home blocks: Hero (streaming SSR + dual CTA), TrustStrip, FeaturedCollections, ClinicianQuote.
- `app/lib/seo/jsonld.ts` — typed builders for Organization, Breadcrumb, Product (with `MedicalDevice` @type extension + `medicalDeviceClass`), FAQ, HowTo, MedicalWebPage; `<JsonLd>` helper.
- `/robots.txt` route — sitemap pointer + bot rules.
- `/pages/styleguide` route — in-context component library for Lighthouse + axe audit.
- 6 ADRs: Hydrogen-over-Liquid, Tailwind-v4-+-shadcn, Remix-RR7-routing, Oxygen-+-CF-fallback, `@regenai/ui`-published, multi-assistant-governance, testing-stack, Sentry-tracing (ADR-001/002/003/004/005/006/007/015).
- CI all-green achieved on `b4794d0`.

### Fixed
- Monorepo root lock file missing (`npm install` at root generates).
- `tests/*.ts` TypeScript parser scope (added to tsconfig include).
- ESLint `eslint-plugin-jest` detection failure on Vitest-using repo (tests ignored in ESLint config).
- lightningcss cross-platform binary issue on Windows-generated lock vs Linux CI (direct `tsc --noEmit` + skipLibCheck as interim; lock regenerate on Linux scheduled for Day 8+).
- Lighthouse CI gated on `OXYGEN_DEPLOYMENT_TOKEN` (blocked on interactive Hydrogen-storefront creation).

### Security
- 30+ secrets dual-written (`.env` + GitHub Actions Secrets) on every new credential.
- Branch protection on `main`: required PR + 1 review, linear history, no force push, conversation resolution required.
- gitleaks CI on every PR + weekly deep history scan.
- Sentry `beforeSend` PII scrubber for `email`/`token`/`auth`/`hk_id`/`biomarker_id`/`protocol_token` params.
