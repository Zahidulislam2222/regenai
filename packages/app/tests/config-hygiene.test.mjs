import assert from 'node:assert/strict';
import {test} from 'node:test';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const file = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('environment names have a documented configuration boundary', () => {
  const types = file('../env.d.ts');
  const example = file('../.env.example');
  const names = [...types.matchAll(/^    ([A-Z][A-Z0-9_]+)\??:/gm)]
    .map((match) => match[1])
    .filter((name) => !['DB'].includes(name));
  for (const name of names) {
    assert.match(example, new RegExp(`^${name}=`, 'm'), `${name} missing from .env.example`);
  }
});

test('preview binds no database and staging binds only its own', () => {
  const config = file('../wrangler.toml');
  const section = (environment) => config.split(`[env.${environment}]`)[1]?.split('\n[env.')[0];
  const databases = (environment) => [...config.matchAll(
    new RegExp(`\\[\\[env\\.${environment}\\.d1_databases\\]\\]([^\\[]*)`, 'g'),
  )].map(([, body]) => ({
    name: body.match(/^database_name = "(.+)"$/m)?.[1],
    id: body.match(/^database_id = "(.+)"$/m)?.[1],
  }));
  for (const environment of ['preview', 'staging']) {
    assert.ok(section(environment), `${environment} config missing`);
    assert.doesNotMatch(config, new RegExp(`\\[\\[env\\.${environment}\\.kv_namespaces\\]\\]`));
  }
  const [production] = databases('production');
  assert.ok(production?.id, 'production database missing');
  assert.deepEqual(databases('preview'), []);
  assert.deepEqual(databases('staging').map(({name}) => name), ['regenai-app-staging']);
  assert.ok(databases('staging')[0].id);
  assert.notEqual(databases('staging')[0].id, production.id);
  assert.doesNotMatch(config, /SHOPIFY_TOKEN_ENC_KEY\s*=/);
});

test('legacy merchant Worker keeps public production routes disabled', () => {
  const config = file('../wrangler.toml');
  const root = config.split('\n[env.')[0];
  const production = config.split('[env.production]')[1]?.split('\n[env.')[0];
  assert.ok(production, 'production config missing');
  assert.match(root, /^workers_dev = false$/m);
  assert.match(root, /^preview_urls = false$/m);
  assert.match(production, /^workers_dev = false$/m);
  assert.match(production, /^preview_urls = false$/m);

  for (const environment of ['preview', 'staging']) {
    const section = config.split(`[env.${environment}]`)[1]?.split('\n[env.')[0];
    assert.ok(section, `${environment} config missing`);
    assert.match(section, /^workers_dev = true$/m);
    assert.match(section, /^preview_urls = true$/m);
  }
});

test('webhook body limit is provided to every Worker environment', () => {
  const config = file('../wrangler.toml');
  for (const section of [config.split('\n[vars]')[1]?.split('\n[')[0],
    ...['preview', 'staging', 'production'].map((name) =>
      config.split(`[env.${name}.vars]`)[1]?.split('\n[')[0])]) {
    assert.ok(section, 'Worker environment is missing');
    assert.match(section, /^SHOPIFY_WEBHOOK_MAX_BODY_BYTES = "65536"$/m);
    assert.match(section, /^PRIVACY_REQUEST_DEADLINE_DAYS = "30"$/m);
  }
});

test('merchant app example declares the signed webhook topics without a real app identity', () => {
  const config = file('../shopify.app.example.toml');
  assert.match(config, /^client_id = "test-client-id"$/m);
  assert.match(config, /^application_url = "https:\/\/app\.example\.test\/auth\/install"$/m);
  assert.match(config, /topics = \["app\/uninstalled"\]\nuri = ".+\/webhooks\/app-uninstalled"/);
  assert.match(config, /compliance_topics = \["customers\/data_request", "customers\/redact", "shop\/redact"\]\nuri = ".+\/webhooks\/privacy"/);
});

test('obvious secrets and plaintext token persistence cannot enter app source', () => {
  const roots = [new URL('../app/', import.meta.url), new URL('../workers/', import.meta.url)];
  const sourceFiles = (root) => readdirSync(root, {withFileTypes: true}).flatMap((entry) => {
    const path = join(fileURLToPath(root), entry.name);
    return entry.isDirectory() ? sourceFiles(new URL(`${entry.name}/`, root)) : [path];
  });
  for (const path of roots.flatMap(sourceFiles)) {
    if (!/\.(?:ts|tsx)$/.test(path)) continue;
    const content = readFileSync(path, 'utf8');
    assert.doesNotMatch(content, /(?:shpat_|sk_live_|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/);
    assert.doesNotMatch(content, /\.bind\(shop,\s*tokenPayload\.access_token/);
  }
});

test('Shopify delivers webhooks to routes that exist', () => {
  // A relative uri is appended to application_url with its path: a delivery then ends in a 404.
  const configs = ['../shopify.app.example.toml', '../shopify.app.toml']
    .filter((path) => existsSync(new URL(path, import.meta.url)));
  const registered = file('../app/routes.ts');
  for (const path of configs) {
    const config = file(path);
    const origin = new URL(config.match(/^application_url = "(.+)"$/m)[1]).origin;
    const uris = [...config.matchAll(/^uri = "(.+)"$/gm)].map(([, uri]) => uri);
    assert.equal(uris.length, 2, path);
    for (const uri of uris) {
      assert.match(uri, /^https:\/\//, `${path}: ${uri} must be a full address`);
      const url = new URL(uri);
      assert.equal(url.origin, origin, path);
      const route = url.pathname.slice(1);
      const module = `routes/${route.replaceAll('/', '.')}.ts`;
      assert.ok(existsSync(new URL(`../app/${module}`, import.meta.url)), `${path}: no file for ${uri}`);
      assert.ok(registered.includes(`route('${route}', '${module}')`), `${path}: ${uri} is not registered`);
    }
  }
});
