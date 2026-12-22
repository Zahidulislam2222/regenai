// The steps of docs/ACCESSIBILITY.md. Each one acts with the keyboard and checks what NVDA announced.
const product = '/products/regenai-concept-pulse';

/** Press one key several times and return what was said each time. */
async function repeat(reader, name, key, times, wait = 700) {
  const said = [];
  for (let turn = 1; turn <= times; turn += 1) {
    said.push(await reader.hear(`${name} ${turn}`, () => reader.key(key), wait));
  }
  return said;
}

/** NVDA follows the focus with a delay; keys sent earlier would act on the old position. */
const settle = 2000;

/** Compare words only: NVDA's log and the page differ in spaces, quotes and line breaks. */
const plain = (text) => text.toLowerCase().replace(/\\n/g, ' ').replace(/[^a-z0-9]/g, '');

const focusAndPress = async (reader, locator, key) => {
  await locator.first().focus();
  await reader.sleep(settle);
  await reader.key(key);
};

export const steps = {
  '1 skip link': async (reader, expect) => {
    // Pages without the 3D scene, which can crash the browser of a machine without a graphics card.
    for (const path of ['/help', '/collections/all']) {
      await reader.open(path);
      // NVDA starts on the first item, which must be the skip link.
      await reader.hear(`${path} wake up`, () => reader.key('Down'));
      const first = await reader.hear(`${path} first item`, () => reader.key('Ctrl+Home'));
      expect(/skip to main content/i.test(first), `${path} does not start with the skip link`);
      await reader.hear(`${path} Enter`, () => reader.key('Enter'), settle);
      const moved = await reader.page.evaluate(() => [location.hash, document.activeElement?.id].join(' '));
      expect(moved === '#main-content main-content', `${path} did not move the focus: "${moved}"`);
      const next = await reader.hear(`${path} Down`, () => reader.key('Down'));
      expect(next && !/navigation|regenai home/i.test(next), `${path}: the reading position did not move past the navigation`);
    }
  },
  '2 headings': async (reader, expect) => {
    await reader.open('/');
    await reader.hear('to the top', () => reader.key('Ctrl+Home'));
    const levels = (await repeat(reader, 'H', 'H', 12))
      .map((said) => Number(said.match(/heading\s+level (\d)/i)?.[1])).filter(Boolean);
    expect(levels[0] === 1, 'the first heading is not level 1');
    expect(levels.length > 4, 'too few headings were announced');
    expect(levels.every((level, index) => !index || level - levels[index - 1] <= 1), `a level is skipped: ${levels}`);
  },
  '3 landmarks': async (reader, expect) => {
    // The page starts inside the banner, so D from the top names the others and Shift+D comes back to it.
    await reader.open('/');
    await reader.hear('to the top', () => reader.key('Ctrl+Home'));
    const said = [...await repeat(reader, 'D', 'D', 9), await reader.hear('top', () => reader.key('Ctrl+Home')),
      await reader.hear('Down', () => reader.key('Down'))].join(' | ');
    for (const name of ['banner', 'main landmark', 'content info']) {
      expect(said.toLowerCase().includes(name), `${name} landmark not announced`);
    }
  },
  '4 page changes': async (reader, expect) => {
    await reader.open('/');
    const list = await reader.hear('open the collection', () =>
      focusAndPress(reader, reader.page.locator('header a[href^="/collections"]'), 'Enter'), 4000);
    expect(/heading level 1/i.test(list), 'the collection page was not announced');
    const item = await reader.hear('open a product', () =>
      focusAndPress(reader, reader.page.locator(`main a[href="${product}"]`), 'Enter'), 4000);
    expect(/pulse one heading level 1/i.test(item), 'the product page was not announced');
  },
  '5 product view': async (reader, expect) => {
    await reader.open(product);
    await reader.hear('to the top', () => reader.key('Ctrl+Home'));
    const said = (await repeat(reader, 'Down', 'Down', 45, 350)).join(' | ');
    expect(/graphic/i.test(said), 'no image description was read');
    expect(/149/.test(said), 'the price was not read');
  },
  '5b 3D scene': async (reader, expect) => {
    // Only the home page draws in 3D.
    await reader.open('/');
    expect(await reader.page.locator('main canvas').count() > 0, 'this machine drew no 3D scene, so the step proves nothing');
    await reader.hear('to the top', () => reader.key('Ctrl+Home'));
    const said = (await repeat(reader, 'Down', 'Down', 30, 350)).join(' | ');
    expect(/render graphic|graphic .*render/i.test(said), 'the still image of the scene was not described');
    expect(!/canvas/i.test(said), 'the 3D canvas was announced');
  },
  '6 search': async (reader, expect) => {
    await reader.open('/search');
    const field = reader.page.locator('main input').first();
    await field.focus();
    await reader.sleep(settle);
    // The list changes with every letter, so the number is announced while typing.
    for (const [text, wanted] of [['roller', /\b1 tool to explore/i], ['zzz', /\b0 tools to explore/i]]) {
      await reader.key('Ctrl+A');
      const said = await reader.hear(`search ${text}`, () => reader.type(text), 3500);
      expect(wanted.test(said), `the outcome for "${text}" was not announced`);
    }
  },
  '7 finder': async (reader, expect) => {
    await reader.open('/quiz');
    const choices = reader.page.locator('main .category-tabs button');
    await choices.first().focus();
    await reader.sleep(settle);
    const named = await reader.hear('second choice', () => reader.key('Tab'));
    expect(/button/i.test(named), 'the choice has no button role');
    const pressed = await reader.hear('choose it', () => reader.key('Space'), 1800);
    expect(/pressed/i.test(pressed), 'the chosen state was not announced');
    expect(/\d+ tools? to explore/i.test(pressed), 'the number of remaining products was not announced');
  },
  '8 assistant': async (reader, expect) => {
    // Not the home page: its 3D scene can crash the browser of a machine without a graphics card.
    await reader.open('/help');
    const opened = await reader.hear('open the assistant', () =>
      focusAndPress(reader, reader.page.locator('.support-launcher'), 'Enter'), 5000);
    expect(/dialog/i.test(opened), 'the dialog was not announced');
    const field = reader.page.locator('#support-message');
    await field.focus();
    await reader.sleep(settle);
    await reader.type('can i order now');
    const answered = await reader.hear('send a question', () => reader.key('Enter'), 15000);
    const answer = await reader.page.locator('.support-message.assistant p').last().textContent();
    expect(answer && plain(answered).includes(plain(answer).slice(0, 60)), 'the answer was not announced');
    const focus = await reader.page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
    expect(focus === 'support-message', `focus did not stay in the question field but is on ${focus}`);
    const controls = (await repeat(reader, 'Shift+Tab', 'Shift+Tab', 2, 1500)).join(' | ');
    expect(/assistant conversation/i.test(controls), 'the conversation has no name');
    expect(/close assistant/i.test(opened + controls), 'the close button has no name');
    await reader.hear('Escape', () => reader.key('Escape'));
  },
  '9 link names': async (reader, expect) => {
    for (const path of ['/help', '/contact', '/policies/privacy']) {
      await reader.open(path);
      const links = await reader.page.locator('main a').evaluateAll((all) =>
        all.map((link) => (link.getAttribute('aria-label') || link.textContent).trim()));
      expect(links.length > 0, `${path}: the page content has no link`);
      expect(links.every((text) => text && !/^(here|click here|more|read more|link)$/i.test(text)), `${path}: unclear link text`);
      await reader.page.locator('#main-content').focus();
      await reader.sleep(settle);
      const said = plain((await repeat(reader, `${path} K`, 'K', links.length)).join(' | '));
      for (const text of links) expect(said.includes(plain(text)), `${path}: link "${text}" was not announced`);
    }
  },
};
