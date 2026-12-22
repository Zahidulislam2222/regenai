function hostOf(value: string): string | null {
  try {
    return new URL(value.includes('://') ? value : `https://${value}`).hostname;
  } catch {
    return null;
  }
}

/**
 * Menu links to this store become site paths; every other address stays whole.
 * The host is compared exactly: a look-alike such as `store.example.evil.test`
 * must never be treated as this store.
 */
export function menuPath(url: string, ownHosts: string[]): string {
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  let target;
  try {
    target = new URL(url);
  } catch {
    return url;
  }
  if (!/^https?:$/.test(target.protocol) || !ownHosts.some((own) => hostOf(own) === target.hostname)) return url;
  // A path that starts with two slashes would lead to another site.
  return `/${target.pathname.replace(/^\/+/, '')}${target.search}${target.hash}`;
}
