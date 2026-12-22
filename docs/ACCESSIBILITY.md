# Accessibility statement

Updated 2026-12-22. Applies to the live application at `https://regenai.zahidul-islam.com` and the storefront source in this repository.

## Standard

RegenAI targets **WCAG 2.2 Level AA** ([W3C](https://www.w3.org/TR/WCAG22/)). This is an engineering target. No formal conformance audit has been performed, so no conformance claim is made.

## What has been tested

| Check | Result | Date |
|---|---|---|
| Automated axe-core WCAG A/AA scans on home, catalog, bag, product, finder, finder result and mobile states | 0 violations | 2026-09-21 |
| Keyboard operation: dialog and bag open/close with Escape; focus returns to the triggering control | Pass | 2026-09-22 |
| Reduced motion (`prefers-reduced-motion`): 3D and scroll animation replaced with still views; all inspection content remains visible | Pass | 2026-09-22 |
| Responsive layout at 390, 768 and 1440 px: no horizontal overflow or missing images | Pass | 2026-09-22 |
| 3D model failure: product still image shown instead | Pass | 2026-09-21 |
| axe-core WCAG 2.2 A/AA scan of every public route, desktop and mobile, fixture build: page status checked first, reduced motion on | 32 passed | 2026-12-22 |
| The same scan against the Shopify catalogue, plus the product and cart states | 36 passed | 2026-12-22 |
| Native 400% browser zoom on seven routes: no horizontal overflow | Pass | 2026-10-03 |
| Focus stays on the Save button and on the changed control after a cart or account change | Pass (component tests) | 2026-12-22 |
| Screen reader | **Not done**: needs a person, steps below | |

Tests ran in Chromium/Chrome on desktop. Details: [FRONTEND-REVIEW.md](FRONTEND-REVIEW.md) and [FRONTEND-DEPLOYMENT.md](FRONTEND-DEPLOYMENT.md).

## Accessibility features

- Semantic landmarks and headings; skip link to main content
- Visible focus indicators; focus trapped in and restored from dialogs
- Motion can be paused; reduced-motion preference respected
- Text alternatives and still-image fallbacks for 3D product views

The separate `@regenai/ui` design system (not used by the live application) builds most of its interactive components on Radix primitives with ARIA semantics.

## Known limitations

- No manual screen-reader testing yet (NVDA, JAWS, VoiceOver, TalkBack).
- No testing in Safari, Firefox or on low-end mobile devices.
- The Shopify catalogue and cart scan runs only on a developer computer: CI has no store token and uses the fixture build.
- Checkout is Shopify-hosted and will be assessed separately once integrated.
- Interactive 3D content may be harder to use with some assistive technologies; equivalent product information is provided in text.

## Screen-reader check (about 20 minutes)

Use NVDA with Chrome or Firefox on the live site. Write down what was announced wherever it differs from the expected result, with the date and the versions used.

| Step | Do this | Expected |
|---|---|---|
| 1 | Open the home page, press Tab once, then Enter | "Skip to main content" is announced and the reading position moves to the main content |
| 2 | Press H several times | Headings follow the page order, without a jump in level |
| 3 | Press D several times | Header, main and footer are announced as landmarks |
| 4 | Open Collections, then a product | The page title and the product name are announced after each page change |
| 5 | On the product page, move through the 3D view | The still-image description is read; the 3D canvas is not announced |
| 6 | Search for "roller", then for "zzz" | The number of results, or that there are none, is announced |
| 7 | Complete the finder by keyboard only | Each question, its options and the chosen state are announced |
| 8 | Open the assistant, ask a question and wait | The answer is announced without moving focus; Stop and Clear have names |
| 9 | Open Help, Contact and Privacy | Links make sense when read as a list (NVDA+F7) |

## Planned

The screen-reader check above, Safari and Firefox checks, and contrast verification of every state.

## Feedback

If you find an accessibility barrier, please [open an issue](https://github.com/Zahidulislam2222/regenai/issues/new?template=bug_report.md) describing the page, what you were trying to do and the assistive technology you use.
