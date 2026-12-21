import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const {packages} = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
const installed = Object.entries(packages).filter(
  ([path, entry]) => path.includes('node_modules/') && !entry.link && !entry.inBundle,
);

test('every locked package has a registry source and a sha512 hash', () => {
  assert.ok(installed.length > 1000, 'lockfile looks empty');
  const unverified = installed
    .filter(([, entry]) => !entry.resolved?.startsWith('https://registry.npmjs.org/') ||
      !entry.integrity?.startsWith('sha512-'))
    .map(([path]) => path);
  assert.deepEqual(unverified, []);
});

test('the workspaces share one Vite, and codegen sits beside Hydrogen', () => {
  const paths = Object.keys(packages);
  assert.deepEqual(paths.filter((path) => path.endsWith('node_modules/vite')), ['node_modules/vite']);
  const home = (name) => paths.find((path) => path.endsWith(`node_modules/@shopify/${name}`))?.split('node_modules/')[0];
  assert.equal(home('hydrogen-codegen'), home('hydrogen'));
});
