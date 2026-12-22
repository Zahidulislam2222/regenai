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
export function menuPath(value: string, ownHosts: string[]): string {
  // Browsers drop these characters, which would turn "/<tab>/host" into "//host".
  const url = value.replace(/[\t\n\r]/g, '');
  // Browsers read "//host" and "/\\host" as another site, so a path keeps one leading slash.
  if (/^[/\\]/.test(url)) return url.replace(/^[/\\]+/, '/');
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
