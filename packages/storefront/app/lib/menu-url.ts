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
  const host = hostOf(url);
  if (!host || !ownHosts.some((own) => hostOf(own) === host)) return url;
  const {pathname, search, hash} = new URL(url);
  return `${pathname}${search}${hash}`;
}
