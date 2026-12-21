import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const rules = JSON.parse(read('../extensions-shared/rules.json'));
const sources = [
  '../extensions-shared/src/lib.rs',
  '../extensions/cart-contraindication/src/lib.rs',
  '../extensions/delivery-customization/src/lib.rs',
  '../extensions/b2b-tiered-pricing/src/lib.rs',
  '../experimental/discount-stacking/src/lib.rs',
];

/** Function code without comments and tests: tests may name real rule values. */
const code = (path) =>
  read(path).split('#[cfg(test)]')[0].replace(/^\s*\/\/.*$/gm, '');

test('Function code takes every rule value from rules.json', () => {
  const words = [
    ...rules.contraindications.flatMap(({tag, label}) => [tag, label]),
    rules.delivery.restricted_device_class,
    rules.delivery.signature_label,
    ...rules.delivery.express_terms,
    ...rules.discounts.company_tiers.map(({name}) => name),
  ];
  const amounts = rules.discounts.volume_steps.map(({subtotal_cents: cents}) => String(cents));
  for (const path of sources) {
    const source = code(path);
    for (const word of words) assert.ok(!source.includes(`"${word}"`), `${path} repeats "${word}"`);
    const numbers = source.replaceAll('_', '');
    for (const amount of amounts) {
      assert.doesNotMatch(numbers, new RegExp(`\\b${amount}(?:u\\d+)?\\b`), `${path} repeats ${amount}`);
    }
    assert.doesNotMatch(source, /const \w*(?:CAP|PCT|TIER|NEEDLE|TERM)\w*:/, `${path} declares its own rule`);
  }
});
