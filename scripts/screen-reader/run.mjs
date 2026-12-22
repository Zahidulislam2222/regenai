// Reads the live site with the real NVDA screen reader and checks what it says. Windows only.
//   node scripts/screen-reader/run.mjs NVDA_PORTABLE_FOLDER OUTPUT_FOLDER
// SITE_ORIGIN is the site to read. STEPS="1 4" runs only those steps. The keyboard is used: do not run it on a computer someone is working on.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
import {steps} from './steps.mjs';

const [nvdaFolder, output] = process.argv.slice(2).map((path) => resolve(path));
const origin = process.env.SITE_ORIGIN;
if (!nvdaFolder || !output || !origin) throw new Error('Expected NVDA folder, output folder and SITE_ORIGIN');
const chosen = Object.entries(steps).filter(([name]) =>
  !process.env.STEPS || process.env.STEPS.split(' ').includes(name.split(' ')[0]));
if (!chosen.length) throw new Error('STEPS matches no step');
const stepLimitMs = 120_000;
const firstWordMs = 10_000;
const config = join(output, 'nvda-config');
const log = join(output, 'nvda.log');
mkdirSync(config, {recursive: true});
writeFileSync(join(config, 'nvda.ini'), readFileSync(new URL('nvda.ini', import.meta.url)));

const helper = spawn('python', ['-u', fileURLToPath(new URL('keys.py', import.meta.url))], {stdio: ['pipe', 'pipe', 'inherit']});
const answers = createInterface({input: helper.stdout})[Symbol.asyncIterator]();
const ask = async (command) => {
  helper.stdin.write(command + '\n');
  return (await answers.next()).value;
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const logText = () => (existsSync(log) ? readFileSync(log, 'utf8') : '');

/** Everything NVDA said after a position in its log, one entry per utterance. */
function speechSince(position) {
  return [...logText().slice(position).matchAll(/^Speaking (\[.*)$/gm)].map(([, sequence]) =>
    [...sequence.replace(/LangChangeCommand \([^)]*\)/g, '').matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)]
      .map((part) => (part[1] ?? part[2]).trim()).filter(Boolean).join(' ')).filter(Boolean);
}

const report = [];
const reader = {
  origin, sleep,
  key: async (name) => {
    const answer = await ask('key ' + name);
    if (answer !== 'ok') throw new Error('Stopped: the test browser is not in front');
  },
  type: async (text) => {
    for (const letter of text) {
      await reader.key(letter === ' ' ? 'Space' : letter);
      await sleep(60);
    }
  },
  /** Do something and collect what NVDA says about it. A busy page can delay the first word. */
  hear: async (name, action, wait = 1200) => {
    const from = logText().length;
    await action();
    for (let waited = 0; waited < firstWordMs && !speechSince(from).length; waited += 250) await sleep(250);
    await sleep(wait);
    const said = speechSince(from);
    report.push({name, said});
    console.log(`  ${name}: ${said.join(' | ').slice(0, 700) || '(silence)'}`);
    return said.join(' | ');
  },
};

let failed = 0;
const nvda = spawn(join(nvdaFolder, 'nvda.exe'), ['-l', '12', '-f', log, '-c', config, '--disable-addons'], {stdio: 'ignore'});
await sleep(8000);
let browser;
/** Every step gets its own browser, so a crash or a leftover state stays in one step. */
async function freshPage() {
  await browser?.close();
  browser = await chromium.launch({headless: false, args: ['--force-renderer-accessibility', '--start-maximized']});
  reader.page = await (await browser.newContext({viewport: null})).newPage();
}

try {
  reader.open = async (path) => {
    await reader.page.goto(origin + path, {waitUntil: 'load'});
    await reader.page.bringToFront();
    if (await ask('raise') !== 'front') throw new Error('The test browser could not be brought to the front');
    await sleep(3000);
  };
  let stuck = false;
  for (const [name, step] of chosen) {
    console.log(name);
    const problems = [];
    try {
      await freshPage();
      let timer;
      const limit = new Promise((_, stop) => {
        timer = setTimeout(() => {
          stuck = true;
          stop(new Error('the step did not finish in time; later steps were not run'));
        }, stepLimitMs);
      });
      const work = step(reader, (condition, text) => { if (!condition) problems.push(text); });
      await Promise.race([work, limit]).finally(() => clearTimeout(timer));
    } catch (error) {
      problems.push(error.message.split('\n')[0]);
    }
    failed += problems.length ? 1 : 0;
    console.log(problems.length ? `  FAIL: ${problems.join('; ')}` : '  PASS');
    report.push({step: name, problems});
    // The late step still presses keys, so nothing after it could be trusted.
    if (stuck) break;
  }
} finally {
  await browser?.close();
  spawn(join(nvdaFolder, 'nvda.exe'), ['-q'], {stdio: 'ignore'});
  helper.kill();
  writeFileSync(join(output, 'report.json'), JSON.stringify(report, null, 1));
  await sleep(2000);
  nvda.kill();
}
console.log(failed ? `${failed} of ${chosen.length} steps failed` : 'All steps passed');
process.exit(failed ? 1 : 0);
