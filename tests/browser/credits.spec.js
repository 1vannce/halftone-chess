import { VERSION } from '../../src/version.js';
import { expect, openSaved, PAGE, test } from './page.js';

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

const boxOf = (page, selector) => page.locator(selector).boundingBox();

const overlap = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function expectClear(page) {
  // The page can scroll, so look at the end of it, where the line is
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const credits = await boxOf(page, '#credits p');
  const { width } = page.viewportSize();
  expect(credits.x).toBeGreaterThanOrEqual(0);
  expect(credits.x + credits.width).toBeLessThanOrEqual(width);
  for (const part of PARTS) {
    expect(overlap(credits, await boxOf(page, part)), `the line covers ${part}`).toBe(false);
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

test('the link can be reached and used by keyboard', async ({ page }) => {
  await openSaved(page, '');
  const link = page.locator('#credits a');
  // It comes last, after the pill bar
  await page.locator('#sound').focus();
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  const popup = page.waitForEvent('popup');
  await page.keyboard.press('Enter');
  await (await popup).close();
});

for (const [width, height] of SIZES) {
  test(`covers nothing at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSaved(page, 'f2f3 e7e5 g2g4 d8h4');
    await expect(page.locator('#scene')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#play-again')).toBeVisible();
    await expectClear(page);
  });

  test(`covers nothing on the flat board at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      const { getContext } = HTMLCanvasElement.prototype;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return kind.startsWith('webgl') ? null : getContext.call(this, kind, ...rest);
      };
    });
    await openSaved(page, 'f2f3 e7e5 g2g4 d8h4');
    await expect(page.locator('body')).toHaveAttribute('data-board', 'flat');
    await expectClear(page);
  });
}

test('is hidden with the other panels during the intro', async ({ page }) => {
  // The 2 second limit is taken away, so a slow computer cannot end the intro first
  await page.addInitScript(() => {
    const { setTimeout } = window;
    window.setTimeout = (run, ms, ...rest) => (ms === 2000 ? 0 : setTimeout(run, ms, ...rest));
  });
  await page.goto(PAGE);
  await expect(page.locator('#intro')).toBeAttached({ timeout: 30_000 });
  await expect(page.locator('#credits')).toHaveCSS('opacity', '0');
});
