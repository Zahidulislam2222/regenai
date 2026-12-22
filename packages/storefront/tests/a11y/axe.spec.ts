/**
 * axe-core WCAG 2.2 AA checks on the public storefront routes.
 *
 * CATALOG_SOURCE selects the product pages, so the same suite covers the fixture
 * build in CI and a local server that reads the real Shopify catalogue.
 */

import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// The same setting as the smoke suite: software rendering of the 3D scene makes results unstable.
test.use({contextOptions: {reducedMotion: 'reduce'}});

const shopify = process.env.CATALOG_SOURCE === 'shopify';
const PRODUCT = shopify ? '/products/regenai-concept-pulse' : '/products/pulse';

/** Route and the status it must answer: an error page that passes axe proves nothing. */
const ROUTES: [string, number][] = [
  ['/', 200],
  ['/collections', 200],
  ['/collections/all', 200],
  ['/collections/release', 200],
  [PRODUCT, 200],
  ['/quiz', 200],
  ['/journal', 200],
  ['/journal/making-pulse-one', 200],
  ['/about', 200],
  ['/evidence', 200],
  ['/help', 200],
  ['/contact', 200],
  ['/policies/privacy', 200],
  ['/cart', 200],
  ['/search?q=roller', 200],
  ['/pages/styleguide', 200],
  ['/not-a-page', 404],
];

for (const [route, status] of ROUTES) {
  test(`${route} — answers ${status} with no WCAG 2.2 AA violations`, async ({page}) => {
    const response = await page.goto(route);
    expect(response?.status()).toBe(status);
    await expect(page.getByRole('heading', {level: 1}).first()).toBeVisible();
    const results = await new AxeBuilder({page})
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    expect(results.violations, JSON.stringify(results.violations, null, 2)).toHaveLength(0);
  });
}

test('a catalogue product suggests others with a stated reason', async ({page}) => {
  test.skip(!shopify, 'Suggestions use the Shopify catalogue');
  await page.goto(PRODUCT);
  const reasons = page.locator('.shopify-related-reason');
  await expect(reasons.first()).toHaveText(/From (the same|another) category: \w+\./);
  expect(await reasons.count()).toBeLessThanOrEqual(3);
});

test('a cart keeps a gift note and returns focus after its line is removed', async ({page}) => {
  test.skip(!shopify || process.env.SANDBOX_CHECKOUT_ENABLED !== 'true', 'Needs the local sandbox cart');
  await page.goto(PRODUCT);
  await page.getByRole('button', {name: 'Add to cart'}).click();
  await expect(page).toHaveURL(/\/cart$/);
  await page.getByLabel('Message for the recipient').fill('For Ada\nEnjoy');
  await page.getByRole('button', {name: 'Save note'}).click();
  await expect(page.getByText('Saved with this cart.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Message for the recipient')).toHaveValue('For Ada\nEnjoy');
  const results = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toHaveLength(0);
  await page.getByRole('button', {name: /^Remove /}).click();
  await expect(page.getByText('Your cart is empty.')).toBeVisible();
  await expect(page.getByRole('heading', {level: 1})).toBeFocused();
});
