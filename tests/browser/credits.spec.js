import { VERSION } from '../../src/version.js';
import { expect, openSaved, test } from './page.js';

// Everything the credit line must stay clear of
const PARTS = ['header', 'nav', '#status', '#board', '#far-player', '#near-player', '#record'];

// Phone, small phone, phone on its side and laptop
const SIZES = [
  [390, 844],
  [360, 640],
  [640, 360],
  [844, 390],
  [1280, 720],
];

// Only the layout matters here, so 3D is never drawn. That keeps these tests quick
// and leaves the computer free for the tests that do draw it.
test.beforeEach(async ({ page }) => {
  await page.route('**/board3d.js', (route) => route.abort());
});

const boxOf = (page, selector) => page.locator(selector).boundingBox();

const overlap = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function expectClear(page, layout) {
  // The page can scroll, so look at the end of it, where the line is
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const credits = await boxOf(page, '#credits p');
  const { width } = page.viewportSize();
  expect(credits.x).toBeGreaterThanOrEqual(0);
  expect(credits.x + credits.width).toBeLessThanOrEqual(width);
  for (const part of PARTS) {
    const covers = overlap(credits, await boxOf(page, part));
    expect(covers, `${layout} layout: the line covers ${part}`).toBe(false);
  }
}

test('shows the name, the link to the portfolio and the version', async ({ page }) => {
  await openSaved(page, '');
  const link = page.getByRole('link', { name: 'Made by Ivan Rey Tagalicud (opens in a new tab)' });
  await expect(link).toHaveAttribute('href', 'https://ivanreytagalicud.dev');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(page.locator('#version')).toHaveText(VERSION);
  await expect(page.locator('#credits')).toContainText(`Version ${VERSION}`);
});

test('the link can be reached and used by keyboard', async ({ page, context }) => {
  // The test does not visit the real site
  await context.route('https://ivanreytagalicud.dev/**', (route) => route.fulfill({ body: '' }));
  await openSaved(page, '');
  // It comes last, after the pill bar
  await page.locator('#sound').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('#credits a')).toBeFocused();
  const popup = page.waitForEvent('popup');
  await page.keyboard.press('Enter');
  await (await popup).close();
});

for (const [width, height] of SIZES) {
  test(`covers nothing at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSaved(page, 'f2f3 e7e5 g2g4 d8h4');
    await expect(page.locator('#play-again')).toBeVisible();
    // Wait until the page has given up on 3D, or it would change the layout later
    await expect(page.locator('body')).toHaveAttribute('data-board', 'flat');
    for (const layout of ['flat', '3d']) {
      await page.evaluate((name) => (document.body.dataset.board = name), layout);
      await expectClear(page, layout);
    }
  });
}

test('is hidden with the other panels during the intro', async ({ page }) => {
  await openSaved(page, '');
  // The intro is set by hand, because the real one ends by itself after 2 seconds
  await page.evaluate(() => (document.body.dataset.intro = ''));
  await expect(page.locator('#credits')).toHaveCSS('opacity', '0');
});

test('nothing is painted over the line, so it keeps its contrast', async ({ page }) => {
  await openSaved(page, '');
  await expect(page.locator('body')).toHaveAttribute('data-board', 'flat');
  for (const layout of ['flat', '3d']) {
    await page.evaluate((name) => (document.body.dataset.board = name), layout);
    for (const theme of ['night', 'day']) {
      await page.evaluate((name) => (document.body.dataset.theme = name), theme);
      // A dot just inside the line, left of the text. The shadow of the pill bar would tint it.
      const { x, y, height } = await boxOf(page, '#credits p');
      const clip = { x: x + 5, y: y + height / 2, width: 1, height: 1 };
      const shot = (await page.screenshot({ clip, animations: 'disabled' })).toString('base64');
      const [seen, wanted] = await page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = new OffscreenCanvas(1, 1).getContext('2d');
        canvas.drawImage(image, 0, 0);
        const seen = [...canvas.getImageData(0, 0, 1, 1).data];
        canvas.fillStyle = getComputedStyle(document.body).getPropertyValue('--background');
        canvas.fillRect(0, 0, 1, 1);
        return [seen, [...canvas.getImageData(0, 0, 1, 1).data]];
      }, shot);
      expect(seen, `${layout} layout, ${theme}`).toEqual(wanted);
    }
  }
});
