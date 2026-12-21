import {createHash} from 'node:crypto';
import seedConfig from '../../../../scripts/catalog-seed/seed-config.json';
import rules from '~/content/recommendation-rules.json';
import {products} from '~/content/recovery';
import type {ShopifyCatalogProduct} from './shopify-catalog.server';

export type ConceptEditorial = {
  summary: string;
  detail: string;
  notice: string;
  category: string;
  specs: {label: string; value: string}[];
};

function normalizedDescription(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Local design notes apply only to the exact owned concept identity. */
export function getConceptEditorial(
  product: Pick<ShopifyCatalogProduct, 'handle' | 'name' | 'description'>,
): ConceptEditorial | null {
  const concept = products.find((item) =>
    product.handle === `${seedConfig.handlePrefix}${item.id}` && product.name === item.name);
  if (!concept) return null;
  const parts = [concept.description, concept.detail, seedConfig.descriptionNotice]
    .map(normalizedDescription);
  const actual = normalizedDescription(product.description);
  const legacyHashes = seedConfig.legacyDescriptionHashes[product.handle as keyof typeof seedConfig.legacyDescriptionHashes] ?? [];
  const verifiedLegacy = legacyHashes.includes(createHash('sha256').update(actual).digest('hex'));
  if (actual !== parts.join(' ') && actual !== parts.join('') && !verifiedLegacy) return null;
  return {
    summary: concept.description,
    detail: concept.detail,
    notice: seedConfig.descriptionNotice,
    category: concept.category,
    specs: concept.specs.map(([label, value]) => ({label, value})),
  };
}

type Candidate = Pick<ShopifyCatalogProduct, 'id' | 'handle' | 'name' | 'description' | 'complete' | 'availableForSale'>;
export type Recommendation<T> = {product: T; reason: string};

/**
 * Same category first, then the one the maintained rules name for it.
 * Only maintained product facts decide: the same page gives everyone the same
 * answer. Unavailable, incomplete, unrecognised and excluded products never appear,
 * and an empty list is returned instead of an unrelated filler.
 */
export function recommendConcepts<T extends Candidate>(
  product: Candidate,
  candidates: T[],
  excludedIds: ReadonlySet<string> = new Set(),
): Recommendation<T>[] {
  const category = getConceptEditorial(product)?.category;
  if (!category) return [];
  const other = (rules.otherCategory as Record<string, string | undefined>)[category];
  const steps = [
    {category, reason: rules.sameCategoryReason.replace('{category}', category)},
    ...(other ? [{category: other, reason: rules.otherCategoryReason.replace('{category}', other)}] : []),
  ];
  const seen = new Set([product.id, ...excludedIds]);
  const picked: Recommendation<T>[] = [];
  for (const step of steps) {
    for (const item of [...candidates].sort((a, b) => a.handle < b.handle ? -1 : 1)) {
      if (picked.length >= rules.limit) return picked;
      if (seen.has(item.id) || !item.complete || !item.availableForSale ||
        getConceptEditorial(item)?.category !== step.category) continue;
      seen.add(item.id);
      picked.push({product: item, reason: step.reason});
    }
  }
  return picked;
}

export function selectDesignCategoryProducts<T extends Pick<ShopifyCatalogProduct, 'handle' | 'name' | 'description'>>(
  category: string,
  candidates: T[],
): T[] {
  return candidates.filter((product) => getConceptEditorial(product)?.category === category);
}
