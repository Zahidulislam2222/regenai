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
| Shopping journey with the real NVDA screen reader, driven by a script | All steps pass | 2026-12-22 |

Tests ran in Chromium/Chrome on desktop. Details: [FRONTEND-REVIEW.md](FRONTEND-REVIEW.md) and [FRONTEND-DEPLOYMENT.md](FRONTEND-DEPLOYMENT.md).

## Accessibility features

- Semantic landmarks and headings; skip link to main content
- Visible focus indicators; focus trapped in and restored from dialogs
- Motion can be paused; reduced-motion preference respected
- Text alternatives and still-image fallbacks for 3D product views

The separate `@regenai/ui` design system (not used by the live application) builds most of its interactive components on Radix primitives with ARIA semantics.

## Known limitations

- The screen-reader check is a script with the real NVDA on Windows and Chrome. Nobody who depends on a screen reader has tested the site, and JAWS, VoiceOver and TalkBack are untested.
- No testing in Safari, Firefox or on low-end mobile devices.
- The Shopify catalogue and cart scan runs only on a developer computer: CI has no store token and uses the fixture build.
- Checkout runs on Shopify and has not been assessed here.
- Interactive 3D content may be harder to use with some assistive technologies; equivalent product information is provided in text.

## Screen-reader check

`scripts/screen-reader` drives the live site by keyboard with the real NVDA screen reader and checks what it announces. After a release, start it on GitHub: Actions, "Screen-reader check", Run workflow. It keeps everything NVDA said as a download. It asks the live assistant one question.

| Step | What it does | What must be announced |
|---|---|---|
| 1 | Skip link on two pages without 3D | "Skip to main content", then the main content |
| 2 | H, from heading to heading | Page order, no jump in level |
| 3 | D, from landmark to landmark | Banner, main and footer |
| 4 | Opens the collection, then a product | The heading of each new page |
| 5, 5b | Reads the product page and the start of the home page | Name, price, image descriptions; not the 3D canvas |
| 6 | Searches "roller", then "zzz" | The number of tools left |
| 7 | Chooses in the finder | The choice, its state and the number of tools left |
| 8 | Asks the assistant a question | The whole answer, without losing the place in the question field |
| 9 | Help, Contact and Privacy | Every link by a name that makes sense alone |

Result of 2026-12-22 (NVDA 2026.3, Chrome, live site): all steps pass. The first runs found four faults, now fixed and released: the chat lost the reader's place while waiting for an answer, the finder changed its list without a word, the number of search results was read as "1tool", and the speaker's name ran into the message. On a machine without a graphics card the 3D scene on the home page can delay speech by several seconds, and in some runs it crashed the test browser. The skip link passed on the home page in two runs before it was moved to pages without 3D for a dependable test. Pausing motion is offered in the header.

## Planned

A test by a person who uses a screen reader every day, Safari and Firefox checks, and contrast verification of every state.

## Feedback

If you find an accessibility barrier, please [open an issue](https://github.com/Zahidulislam2222/regenai/issues/new?template=bug_report.md) describing the page, what you were trying to do and the assistive technology you use.
