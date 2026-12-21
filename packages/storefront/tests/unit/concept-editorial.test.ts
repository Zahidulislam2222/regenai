import {describe, expect, it} from 'vitest';
import {getConceptEditorial, recommendConcepts, selectDesignCategoryProducts} from '../../app/lib/concept-editorial.server';
import {getDesignCategoryByHandle, products} from '../../app/content/recovery';
import rules from '../../app/content/recommendation-rules.json';
import seedConfig from '../../../../scripts/catalog-seed/seed-config.json';

function identity(id: string) {
  const item = products.find((value) => value.id === id);
  if (!item) throw new Error('Missing test concept');
  return {id, handle: `${seedConfig.handlePrefix}${id}`, name: item.name,
    description: `${item.description} ${item.detail} ${seedConfig.descriptionNotice}`};
}

describe('owned Shopify concept editorial', () => {
  it('uses validated local design notes only for the exact seeded identity', () => {
    const pulse = identity('pulse');
    const concept = getConceptEditorial(pulse);
    expect(concept?.detail).toContain('original product');
    expect(concept?.specs).toContainEqual({label: 'Status', value: 'product; not for sale'});
    const source = products.find((item) => item.id === 'pulse');
    if (!source) throw new Error('Missing test concept');
    expect(getConceptEditorial({...pulse,
      description: `${source.description}${source.detail}${seedConfig.descriptionNotice}`})).not.toBeNull();
    expect(getConceptEditorial({...pulse, name: 'Different title'})).toBeNull();
    expect(getConceptEditorial({...pulse, handle: 'regenai-concept-unknown'})).toBeNull();
    expect(getConceptEditorial({...pulse, description: 'Changed description'})).toBeNull();
    expect(getConceptEditorial({...pulse, description: `${pulse.description} New sales claim.`})).toBeNull();
  });

  const candidate = (id: string, change = {}) => ({...identity(id), complete: true, availableForSale: true, ...change});
  const ids = (list: ReturnType<typeof recommendConcepts>) => list.map(({product}) => (product as {id: string}).id);

  it('recommends the same category first, then the category named by the rules, with a true reason', () => {
    const all = ['pulse', 'roller', 'bands', 'wrap', 'balls', 'sensor'].map((id) => candidate(id));
    for (const {id, category} of products) {
      const result = recommendConcepts(candidate(id), all);
      expect(ids(result)).not.toContain(id);
      expect(result.length).toBe(rules.limit);
      const same = result.filter(({product}) => getConceptEditorial(product)?.category === category);
      expect(result.slice(0, same.length)).toEqual(same);
      for (const {product, reason} of result) {
        expect(reason).toContain(getConceptEditorial(product)?.category);
        expect(reason.startsWith('From the same')).toBe(getConceptEditorial(product)?.category === category);
      }
      expect(recommendConcepts(candidate(id), [...all].reverse())).toEqual(result);
    }
  });

  it('leaves out unavailable, incomplete, excluded and unrecognised products', () => {
    const pulse = candidate('pulse');
    const others = [candidate('balls', {availableForSale: false}), candidate('wrap', {complete: false}),
      candidate('sensor'), candidate('roller'), candidate('bands', {name: 'Changed title'})];
    expect(ids(recommendConcepts(pulse, others))).toEqual(['sensor']);
    expect(recommendConcepts(pulse, others, new Set(['sensor']))).toEqual([]);
    expect(recommendConcepts({...pulse, name: 'Changed title'}, others)).toEqual([]);
    expect(recommendConcepts(pulse, [])).toEqual([]);
  });

  it('keeps the rules complete and pointed at real categories', () => {
    const categories = [...new Set(products.map((item) => item.category))].sort();
    expect(Object.keys(rules.otherCategory).sort()).toEqual(categories);
    for (const [from, to] of Object.entries(rules.otherCategory)) {
      expect(categories).toContain(to);
      expect(to).not.toBe(from);
    }
  });

  it('allows only maintained category handles and exact owned concept identities', () => {
    expect(getDesignCategoryByHandle('release')).toBe('Release');
    expect(getDesignCategoryByHandle('move')).toBe('Move');
    expect(getDesignCategoryByHandle('reset')).toBe('Reset');
    expect(getDesignCategoryByHandle('hydrogen')).toBeNull();
    expect(getDesignCategoryByHandle('RELEASE')).toBeNull();
    const pulse = identity('pulse');
    const balls = identity('balls');
    const roller = identity('roller');
    expect(selectDesignCategoryProducts('Release', [pulse, balls, roller])).toEqual([pulse, balls]);
    expect(selectDesignCategoryProducts('Release', [pulse, {...balls, name: 'Sample product'}, roller])).toEqual([pulse]);
  });
});
