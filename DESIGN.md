# Design

This file says where design values live and how to use them. It does not repeat the values: change a value in its owner file only.

## Token owners

| What | Owner file | Used by |
|---|---|---|
| Live storefront palette, fonts, gutter, easing, duration and maximum width | `:root` block at the top of `packages/storefront/app/features/recovery/recovery.css` | Every storefront route; this is the only stylesheet the application root loads |
| Assistant chat and Support Studio theme | Copied from the storefront stylesheet by `services/assistant/sync_theme.py`, configured in `services/assistant/theme-sync.json` | Assistant static pages; run `python sync_theme.py --check` to detect drift |
| Motion and 3D settings | `packages/storefront/app/config/recovery.ts` | Product scene, hero, reduced-motion fallbacks |
| Interface copy, pages, editorial, catalog content | JSON files in `packages/storefront/app/content/` | Storefront views and the assistant's storefront knowledge file |
| Shared component package | `packages/ui` | Workspace reuse and Storybook only; it is not the source of the live storefront's tokens |

## Known duplication

An earlier token set still exists in three places: `docs/design-system/brand-tokens.json`, `packages/storefront/app/styles/tailwind.css` and `packages/storefront/app/lib/tokens.ts`. The application root does not load that stylesheet. Do not extend this set. Removing it or generating it from one source is a separate, reviewed change.

## Using the design

- The owner selected the bone and blue recovery design with the original Blender product renders. Preserve it; a visual change needs the owner's request.
- Reuse the existing custom properties and components before adding new ones. A new token is added once, in the owner file, with a name that states its role.
- Assistant pages must match the storefront. After changing storefront tokens or fonts, run the theme sync and commit both sides together.
- Fonts are the two local variable families already bundled. Do not add a hosted font.
- Every animated element needs a reduced-motion state and every 3D scene a still fallback.
- Target WCAG 2.2 AA: visible focus, keyboard access, 400% zoom without horizontal scrolling, and touch targets that pass the existing mobile checks.

## States every component needs

Default, hover, focus-visible, active, disabled, loading, empty and error. Product and cart views also need sold-out and closed-ordering states with truthful labels.

## Evidence

Accessibility scope and limits are in `docs/ACCESSIBILITY.md`. Frontend acceptance criteria and review results are in `docs/FRONTEND-SPEC.md` and `docs/FRONTEND-REVIEW.md`.
