const { test, expect } = require('@playwright/test');

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => r.status() >= 400 && errors.push(r.url()));
  await page.clock.install();
  await page.addInitScript(() => addEventListener('railhead:signal', e => { window.signal = e.detail; }));
});
test.afterEach(() => expect(errors).toEqual([]));

async function load(page, saved) {
  if (saved) await page.addInitScript(s => { localStorage.railhead ??= JSON.stringify(s); }, saved);
  await page.goto('./');
}
async function depart(page) {
  await page.locator('#box .main').click();
  await page.getByRole('button', { name: 'Depart' }).click();
}
// Waits for the next character and returns it.
async function hear(page) {
  await expect.poll(async () => {
    await page.clock.runFor(100);
    return page.evaluate(() => window.signal);
  }).toBeTruthy();
  return page.evaluate(() => {
    const char = window.signal;
    window.signal = null;
    return char;
  });
}

test('naming every letter lays the line, adds a letter and is remembered', async ({ page }) => {
  await load(page);
  await depart(page);
  await expect(page.locator('#keys button:enabled')).toHaveText(['K', 'M']);
  for (let i = 0; i < 20; i++) await page.keyboard.press(await hear(page));
  await page.clock.runFor(6000);
  await expect(page.locator('#box')).toContainText('Arrived at Marrow');
  await expect(page.locator('#box')).toContainText('Golden spike');
  await page.reload();
  await expect(page.locator('#score')).toHaveText('1/40');
  await page.getByRole('button', { name: 'Continue from Marrow' }).click();
  await page.getByRole('button', { name: 'Depart' }).click();
  await expect(page.locator('#keys button:enabled')).toHaveText(['U', 'K', 'M']);
});

test('a wrong tap takes up a rail and shows the letter that sounded', async ({ page }) => {
  await load(page);
  await depart(page);
  const sent = await hear(page);
  const other = sent === 'K' ? 'M' : 'K';
  await page.locator('#keys').getByRole('button', { name: other }).click();
  await page.clock.runFor(50);
  await expect(page.locator('#message')).toHaveText(`That was ${sent}, not ${other}. Press ${sent}.`);
  await expect(page.locator('#left')).toHaveText('21 to go');
});

test('after a miss the letter repeats until it is named, at no further cost', async ({ page }) => {
  await load(page);
  await depart(page);
  const sent = await hear(page);
  const other = sent === 'K' ? 'M' : 'K';
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press(other);
    expect(await hear(page)).toBe(sent);
  }
  await page.clock.runFor(3000);
  expect(await page.evaluate(() => window.signal)).toBeNull();
  await page.keyboard.press(sent);
  await page.keyboard.press(await hear(page));
  await page.clock.runFor(50);
  await expect(page.locator('#left')).toHaveText('20 to go');
});

test('the train runs out of track when nobody answers', async ({ page }) => {
  await load(page);
  await depart(page);
  await page.clock.runFor(25000);
  await expect(page.locator('#box h2')).toHaveText('The train has run out of track');
  await page.getByRole('button', { name: 'Try again' }).click();
  await hear(page);
  await expect(page.locator('#left')).toHaveText('20 to go');
});

test('a pause holds the train and repeats the letter on return', async ({ page }) => {
  await load(page);
  await depart(page);
  const sent = await hear(page);
  await page.keyboard.press('Escape');
  await page.clock.runFor(60000);
  await expect(page.locator('#box h2')).toHaveText('Paused');
  await page.keyboard.press('Escape');
  expect(await hear(page)).toBe(sent);
});

test('a letter pressed before a restarted leg begins is ignored', async ({ page }) => {
  await load(page);
  await depart(page);
  await hear(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Start this leg again' }).click();
  await page.keyboard.press('K');
  await page.clock.runFor(50);
  await expect(page.locator('#left')).toHaveText('20 to go');
});

test('Options opened at a station returns to that station', async ({ page }) => {
  await load(page, { leg: 4 });
  await page.locator('#box .main').click();
  await page.locator('#options-button').click();
  await page.getByRole('combobox', { name: 'Train' }).selectOption('slow');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('#box h2')).toHaveText('Ember station');
  expect(await page.evaluate(() => JSON.parse(localStorage.railhead).pace)).toBe('slow');
});

test('the last leg ends the line', async ({ page }) => {
  await load(page, { leg: 39 });
  await depart(page);
  for (let i = 0; i < 30; i++) await page.keyboard.press(await hear(page));
  await page.clock.runFor(6000);
  await expect(page.locator('#box h2')).toHaveText('Xing, end of the line');
});

test('the signal lamp flashes with sound off', async ({ page }) => {
  await load(page, { lamp: true, sound: false });
  await depart(page);
  await page.evaluate(() => {
    window.flashes = 0;
    new MutationObserver(() => {
      if (document.getElementById('glyph').classList.contains('lit')) window.flashes++;
    }).observe(document.getElementById('glyph'), { attributeFilter: ['class'] });
  });
  await hear(page);
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => window.flashes)).toBeGreaterThanOrEqual(2);
});

for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 800]]) {
  test(`every screen fits ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, { leg: 12 });
    const fits = async () => expect(await page.evaluate(() => {
      const right = Math.max(...[...document.querySelectorAll('header *, #box *, #play *')].map(e => e.getBoundingClientRect().right));
      return Math.max(right, document.documentElement.scrollWidth) - innerWidth;
    })).toBeLessThanOrEqual(0);
    await fits();
    for (const name of ['line', 'options']) {
      await page.locator(`#${name}-button`).click();
      await fits();
    }
    await page.keyboard.press('Escape');
    await depart(page);
    await hear(page);
    await fits();
    const pauseButton = await page.locator('#pause').boundingBox();
    expect(pauseButton.y + pauseButton.height).toBeLessThanOrEqual(height);
  });
}
