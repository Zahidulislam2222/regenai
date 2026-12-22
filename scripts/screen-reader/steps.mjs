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

const focusAndPress = async (reader, locator, key) => {
  await locator.first().focus();
  await reader.sleep(700);
  await reader.key(key);
};

export const steps = {
  '1 skip link': async (reader, expect) => {
    await reader.open('/');
    const tab = await reader.hear('Tab', () => reader.key('Tab'));
    expect(/skip to main content/i.test(tab), 'the first Tab does not reach the skip link');
    await reader.hear('Enter', () => reader.key('Enter'));
    const next = await reader.hear('Down', () => reader.key('Down'));
    expect(next && !/navigation/i.test(next), 'the reading position did not move past the navigation');
  },
  '2 headings': async (reader, expect) => {
    await reader.open('/');
    const levels = (await repeat(reader, 'H', 'H', 12))
      .map((said) => Number(said.match(/heading\s+level (\d)/i)?.[1])).filter(Boolean);
    expect(levels[0] === 1, 'the first heading is not level 1');
    expect(levels.length > 4, 'too few headings were announced');
    expect(levels.every((level, index) => !index || level - levels[index - 1] <= 1), `a level is skipped: ${levels}`);
  },
  '3 landmarks': async (reader, expect) => {
    await reader.open('/');
    const said = (await repeat(reader, 'D', 'D', 8)).join(' | ');
    for (const name of ['banner', 'main', 'content info']) {
      expect(said.toLowerCase().includes(name), `${name} landmark not announced`);
    }
  },
  '4 page changes': async (reader, expect) => {
    await reader.open('/');
    const list = await reader.hear('open the collection', () =>
      focusAndPress(reader, reader.page.locator('header a[href^="/collections"]'), 'Enter'), 4000);
    expect(/collection|concepts/i.test(list) && /regenai/i.test(list), 'the collection page was not announced');
    const item = await reader.hear('open a product', () =>
      focusAndPress(reader, reader.page.locator(`main a[href="${product}"]`), 'Enter'), 4000);
    expect(/pulse/i.test(item), 'the product page was not announced');
  },
  '5 product view': async (reader, expect) => {
    await reader.open(product);
    await reader.key('Ctrl+Home');
    const said = (await repeat(reader, 'Down', 'Down', 45, 350)).join(' | ');
    expect(/graphic/i.test(said), 'no image description was read');
    expect(!/canvas/i.test(said), 'the 3D canvas was announced');
    expect(/149/.test(said), 'the price was not read');
  },
  '6 search': async (reader, expect) => {
    await reader.open('/search');
    const field = reader.page.locator('main input').first();
    for (const [text, wanted] of [['roller', /\b\d+ (result|product|concept|match)|result/i], ['zzz', /no (result|product|concept|match)|nothing|0 /i]]) {
      await field.focus();
      await reader.key('Ctrl+A');
      await reader.type(text);
      const said = await reader.hear(`search ${text}`, () => reader.key('Enter'), 3500);
      expect(wanted.test(said), `the outcome for "${text}" was not announced`);
    }
  },
  '7 finder': async (reader, expect) => {
    await reader.open('/quiz');
    const choices = reader.page.locator('main .category-tabs button');
    await choices.first().focus();
    const named = await reader.hear('second choice', () => reader.key('Tab'));
    expect(/button/i.test(named), 'the choice has no button role');
    const pressed = await reader.hear('choose it', () => reader.key('Space'), 1800);
    expect(/pressed/i.test(pressed), 'the chosen state was not announced');
    expect(/\d+ (product|result|concept)/i.test(pressed), 'the number of remaining products was not announced');
  },
  '8 assistant': async (reader, expect) => {
    await reader.open('/');
    const opened = await reader.hear('open the assistant', () =>
      focusAndPress(reader, reader.page.locator('.support-launcher'), 'Enter'), 5000);
    expect(/dialog/i.test(opened), 'the dialog was not announced');
    const field = reader.page.locator('#support-message');
    await field.focus();
    await reader.type('can i order now');
    const answered = await reader.hear('send a question', () => reader.key('Enter'), 15000);
    expect(/not open|cannot|closed|no ordering|isn.t|not (yet )?available|can.t/i.test(answered), 'the answer was not announced');
    const focus = await reader.page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
    expect(focus === 'support-message', `focus did not stay in the question field but is on ${focus}`);
    await field.focus();
    const controls = (await repeat(reader, 'Shift+Tab', 'Shift+Tab', 2)).join(' | ');
    expect(/close assistant/i.test(controls), 'the close button has no name');
    await reader.hear('Escape', () => reader.key('Escape'));
  },
  '9 link names': async (reader, expect) => {
    for (const path of ['/help', '/contact', '/policies/privacy']) {
      await reader.open(path);
      const links = await reader.page.locator('main a').evaluateAll((all) =>
        all.map((link) => (link.getAttribute('aria-label') || link.textContent).trim()));
      expect(links.every((text) => text && !/^(here|click here|more|read more|link)$/i.test(text)), `${path}: unclear link text`);
      await reader.page.locator('main').first().evaluate((main) => { main.tabIndex = -1; main.focus(); });
      const said = (await repeat(reader, `${path} K`, 'K', 4)).join(' | ');
      expect(/link/i.test(said), `${path}: links were not announced`);
    }
  },
};
