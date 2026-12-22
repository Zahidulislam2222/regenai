// Open-model browsing against the local two-copy setup in deploy/local-scale.
// Every limit comes from the profile; a missing, larger or remote value stops the run.
import {check} from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import {Counter} from 'k6/metrics';

const profile = JSON.parse(open('../profiles/local-smoke.json'));
const servedByA = new Counter('served_by_a');
const servedByB = new Counter('served_by_b');
const target = __ENV.TARGET;
const {run, routes, thresholds} = profile;
// Authorized in PROJECT_PLAN.md, section Load tests. Raising them needs the owner's decision, not a profile edit.
const ceilings = {vus: 5, starts_per_second: 2, seconds: 60, requests: 120};

if (!/^http:\/\/balancer:\d+$/.test(target || '')) throw new Error('Only the local balancer may be tested');
if (!(run.vus <= ceilings.vus && run.starts_per_second <= ceilings.starts_per_second &&
      run.seconds <= ceilings.seconds && run.starts_per_second * run.seconds <= ceilings.requests)) {
  throw new Error('The profile exceeds its authorized ceiling');
}

// Smooth weighted order: the same for every run, and every route appears early.
const total = routes.reduce((sum, route) => sum + route.weight, 0);
const credit = routes.map(() => 0);
const order = Array.from({length: total}, () => {
  routes.forEach((route, index) => { credit[index] += route.weight; });
  const next = credit.indexOf(Math.max(...credit));
  credit[next] -= total;
  return routes[next];
});

export const options = {
  scenarios: {browse: {
    executor: 'constant-arrival-rate', rate: run.starts_per_second, timeUnit: '1s',
    duration: `${run.seconds}s`, preAllocatedVUs: run.vus, maxVUs: run.vus,
  }},
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    checks: [`rate==${1 - thresholds.failed_checks}`],
    dropped_iterations: [`count<=${thresholds.dropped_iterations}`],
    http_req_duration: [`p(95)<${thresholds.p95_ms}`, `p(99)<${thresholds.p99_ms}`],
    // A route that is never requested has no samples, and count>0 fails.
    ...Object.fromEntries(routes.map((route) => [`http_reqs{name:${route.name}}`, ['count>0']])),
    served_by_a: ['count>0'],
    served_by_b: ['count>0'],
  },
};

export default function browse() {
  const route = order[exec.scenario.iterationInTest % order.length];
  const response = http.get(target + route.path, {
    tags: {name: route.name}, redirects: 0, timeout: '10s', responseCallback: http.expectedStatuses(route.status || 200),
  });
  if (/^storefront-[ab]:/.test(response.headers['X-Served-By'] || '')) {
    (response.headers['X-Served-By'].startsWith('storefront-a') ? servedByA : servedByB).add(1);
  }
  check(response, {
    'expected status': (r) => r.status === (route.status || 200),
    'expected content': (r) => String(r.body).includes(route.contains),
    'private pages are not cacheable': (r) => !route.private || /no-store/.test(r.headers['Cache-Control'] || ''),
  }, {name: route.name});
}

export function handleSummary(data) {
  return {'/out/summary.json': JSON.stringify({profile: profile.profile_id, revision: profile.revision, ...data}, null, 2)};
}
