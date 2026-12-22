// Checks the live site from outside its own server. Exit 0 = up, 1 = down.
// The run history of the uptime workflow is the availability record.
import {appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

/** Each check names a page and what a working answer must contain. */
export const CHECKS = [
  {name: 'home', path: '/', valid: (body) => body.includes('RegenAI') && body.includes('</html>')},
  {name: 'catalogue', path: '/products/regenai-concept-pulse', valid: (body) => body.includes('Pulse') && body.includes('</html>')},
  {name: 'assistant', path: '/assistant/health', valid: (body) => {
    const health = JSON.parse(body);
    // Releases before 2026-12-22 do not report the age of the last backup.
    return health.status === 'ok' && health.worker === 'running' && (health.backup ?? 'current') === 'current';
  }},
];

export async function probe(origin, check, {fetcher = fetch, attempts = 3, pauseMs = 10_000, timeoutMs = 20_000} = {}) {
  let reason = '';
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const started = performance.now();
    try {
      const response = await fetcher(new URL(check.path, origin), {
        redirect: 'error', signal: AbortSignal.timeout(timeoutMs), headers: {'User-Agent': 'regenai-uptime-check'},
      });
      const body = await response.text();
      const ms = Math.round(performance.now() - started);
      if (response.status === 200 && check.valid(body)) return {name: check.name, up: true, ms, attempt};
      reason = response.status === 200 ? 'unexpected content' : `http ${response.status}`;
    } catch (error) {
      reason = error.name === 'TimeoutError' ? 'timeout' : 'no valid answer';
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }
  return {name: check.name, up: false, reason};
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const results = await Promise.all(CHECKS.map((check) => probe(process.env.UPTIME_ORIGIN, check)));
  const lines = results.map((item) => item.up
    ? `${item.name}: up in ${item.ms} ms (attempt ${item.attempt})` : `${item.name}: down, ${item.reason}`);
  console.log(lines.join('\n'));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `report<<END_REPORT\n${lines.join('\n')}\nEND_REPORT\n`);
  process.exitCode = results.every((item) => item.up) ? 0 : 1;
}
