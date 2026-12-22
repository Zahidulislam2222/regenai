// @vitest-environment node
import {describe, expect, it} from 'vitest';
import {formatMoney} from '../../app/lib/format-money';
import {menuPath} from '../../app/lib/menu-url';
import {protectPrivateResponse, withoutRestrictedHeaders} from '../../app/lib/response-policy';

describe('menu links', () => {
  const own = ['regenai.example.test', 'https://shop.example.test'];
  it('shortens only addresses on this store', () => {
    expect(menuPath('https://regenai.example.test/pages/a?b=1#c', own)).toBe('/pages/a?b=1#c');
    expect(menuPath('https://shop.example.test/x', own)).toBe('/x');
    expect(menuPath('/policies/privacy', own)).toBe('/policies/privacy');
    // Never a link that leaves the site while looking like a path.
    expect(menuPath('https://shop.example.test//evil.test/x', own)).toBe('/evil.test/x');
    expect(menuPath('//evil.test/x', own)).toBe('/evil.test/x');
    expect(menuPath('/\\evil.test/x', own)).toBe('/evil.test/x');
    expect(menuPath('/\t/evil.test/x', own)).toBe('/evil.test/x');
    for (const whole of ['mailto:help@shop.example.test', 'shop.example.test/x', 'tel:123']) expect(menuPath(whole, own)).toBe(whole);
    for (const other of ['https://regenai.example.test.evil.test/x', 'https://evil.test/regenai.example.test',
      'https://evil.test/?u=https://shop.example.test', 'https://x.myshopify.com.evil.test/']) {
      expect(menuPath(other, own)).toBe(other);
    }
  });
});

describe('Worker entry rules', () => {
  it('drops headers that would name another buyer address and keeps the rest', async () => {
    const request = new Request('https://store.example.test/cart', {method: 'POST', body: 'a=1',
      headers: {'oxygen-buyer-ip': '1.2.3.4', 'X-Forwarded-For': '1.2.3.4', cookie: 'a=b'}});
    const clean = withoutRestrictedHeaders(request);
    expect([...clean.headers.keys()].sort()).toEqual(['content-type', 'cookie']);
    expect([clean.method, await clean.text()]).toEqual(['POST', 'a=1']);
    const plain = new Request('https://store.example.test/');
    expect(withoutRestrictedHeaders(plain)).toBe(plain);
  });

  it('keeps page data and cookies out of shared caches, twice without change', () => {
    const cached = {'cache-control': 'public, max-age=60'};
    const policy = (headers: Record<string, string>, path = '/x') => {
      const once = protectPrivateResponse(new Response('', {headers}), path);
      return protectPrivateResponse(once, path).headers.get('cache-control');
    };
    expect(policy({...cached, 'content-type': 'text/html'})).toBe('private, no-store, no-transform');
    expect(policy(cached, '/cart.data')).toBe('private, no-store');
    expect(policy({...cached, 'set-cookie': 'a=b'})).toBe('private, no-store');
    expect(policy(cached, '/robots.txt')).toBe('public, max-age=60');
  });
});

describe('prices', () => {
  it('returns null instead of an invented or broken price', () => {
    expect(formatMoney({amount: '129.5', currencyCode: 'USD'})).toBe('$129.50');
    for (const bad of [null, undefined, {amount: '', currencyCode: 'USD'}, {amount: 'x', currencyCode: 'USD'},
      {amount: '1', currencyCode: 'not-a-currency'}]) expect(formatMoney(bad)).toBeNull();
  });
});
