import assert from 'node:assert/strict';
import test from 'node:test';
import {CHECKS, probe} from '../.github/scripts/uptime-probe.mjs';

const [home, , assistant] = CHECKS;
const quick = {attempts: 2, pauseMs: 0};
const answers = (...list) => {
  let index = 0;
  return async () => {
    const next = list[Math.min(index++, list.length - 1)];
    if (next instanceof Error) throw next;
    return new Response(next.body, {status: next.status ?? 200});
  };
};
const page = {body: '<html>RegenAI</html>'};

test('a working page is up and one short interruption is tolerated', async () => {
  assert.equal((await probe('https://x.test', home, {...quick, fetcher: answers(page)})).up, true);
  const retried = await probe('https://x.test', home, {...quick, fetcher: answers(new Error('reset'), page)});
  assert.deepEqual([retried.up, retried.attempt], [true, 2]);
});

test('an error status, an empty page and no answer are down', async () => {
  for (const [answer, reason] of [[{status: 502, body: ''}, 'http 502'], [{body: 'ok'}, 'unexpected content'],
    [new Error('refused'), 'no valid answer']]) {
    assert.deepEqual(await probe('https://x.test', home, {...quick, fetcher: answers(answer)}),
      {name: 'home', up: false, reason});
  }
});

test('the assistant needs a running worker and a current backup', async () => {
  const state = async (health) => (await probe('https://x.test', assistant,
    {...quick, fetcher: answers({body: JSON.stringify(health)})})).up;
  assert.equal(await state({status: 'ok', worker: 'running', backup: 'current'}), true);
  assert.equal(await state({status: 'ok', worker: 'running'}), true);
  assert.equal(await state({status: 'ok', worker: 'running', backup: 'overdue'}), false);
  assert.equal(await state({status: 'ok', worker: 'starting'}), false);
});
