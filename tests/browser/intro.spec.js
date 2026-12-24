// The intro on the 3D board, and every way past it.

import { PAGE, expect, keepPieces, moves, openSaved, ready, square, startTwoPlayers, test, title } from './page.js';

test.describe.configure({ timeout: 120_000 });

// These tests look at the pieces and the page, never at the picture
test.use({ drawing: false });

const cover = (page) => page.locator('#intro');
const scene = (page) => page.locator('#scene');

// Counts the intros and the audio contexts. The time limit of the intro is
// taken away with "stay", so a slow computer cannot end it before the test does.
async function open(page, { stay = false } = {}) {
  await page.addInitScript((keep) => {
    window.intros = 0;
    window.contexts = 0;
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes) {
        window.intros += [...addedNodes].filter(({ id }) => id === 'intro').length;
      }
    }).observe(document, { childList: true, subtree: true });
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        window.contexts += 1;
      }
    };
    const { setTimeout } = window;
    window.setTimeout = (run, ms, ...rest) =>
      keep && ms === 2000 ? 0 : setTimeout(run, ms, ...rest);
  }, stay);
  await page.goto(PAGE);
}

// Stops the clock of the scene in the middle of the intro, with pieces in the air.
// Otherwise a slow computer could draw one frame before that moment and the next after it.
async function holdHalfway(page) {
  await page.addInitScript(() => {
    const realNow = performance.now.bind(performance);
    let start = null;
    performance.now = () => {
      if (!document.body?.hasAttribute('data-intro')) return realNow();
      start ??= realNow();
      return Math.min(realNow(), start + 900);
    };
    const { requestAnimationFrame } = window;
    window.requestAnimationFrame = (draw) => requestAnimationFrame(() => draw(performance.now()));
  });
}

// 3D loads only when the returned function is called
async function holdLoading(page) {
  let load;
  const wait = new Promise((resolve) => {
    load = resolve;
  });
  await page.route('**/board3d.js', async (route) => {
    await wait;
    await route.fallback();
  });
  return load;
}

const count = (page, name) => page.evaluate((key) => window[key], name);

async function playsE4(page) {
  await square(page, 'e2').dispatchEvent('click');
  await square(page, 'e4').dispatchEvent('click');
  await expect(moves(page).first()).toHaveText('e4');
}

test.describe('with real drawing', () => {
  // The whole intro is drawn here
  test.use({ drawing: true });

  test('the intro plays once, ends by itself and makes no sound', async ({ page }) => {
    await open(page);
    await ready(page);
    await expect(cover(page)).toHaveCount(0, { timeout: 30_000 });
    expect(await count(page, 'intros')).toBe(1);
    expect(await count(page, 'contexts')).toBe(0);
    await expect(page.getByRole('button', { name: 'New game' })).toHaveCSS('opacity', '1');
    await playsE4(page);
  });
});

for (const hasTouch of [false, true]) {
  test.describe(hasTouch ? 'with a finger' : 'with a mouse', () => {
    test.use({ hasTouch });

    test('a tap skips, and does nothing else', async ({ page }) => {
      await open(page, { stay: true });
      await expect(cover(page)).toBeVisible({ timeout: 30_000 });
      const button = await page.getByRole('button', { name: 'New game' }).boundingBox();
      const x = button.x + button.width / 2;
      const y = button.y + button.height / 2;
      if (hasTouch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      await expect(cover(page)).toHaveCount(0);
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      await expect(page.locator('[aria-selected="true"]')).toHaveCount(0);
      await expect(moves(page)).toHaveCount(0);

      // The next tap works as usual
      if (hasTouch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      await expect(page.locator('dialog[open]')).toHaveCount(1);
    });
  });
}

test('the intro ends at once under a finger, and the cover stays until it lifts', async ({ page }) => {
  await open(page, { stay: true });
  await expect(cover(page)).toBeVisible({ timeout: 30_000 });
  await page.mouse.move(195, 420);
  await page.mouse.down();
  await expect(page.locator('body')).not.toHaveAttribute('data-intro');
  await expect(cover(page)).toHaveCount(1);
  await page.mouse.move(150, 300, { steps: 3 });
  await page.mouse.up();
  await expect(cover(page)).toHaveCount(0);
  await expect(page.locator('[aria-selected="true"]')).toHaveCount(0);
});

for (const key of ['Enter', 'Space', 'Escape', 'Tab']) {
  test(`${key} skips the intro`, async ({ page }) => {
    await open(page, { stay: true });
    await expect(cover(page)).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press(key);
    await expect(cover(page)).toHaveCount(0);
    await expect(moves(page)).toHaveCount(0);
    await playsE4(page);
  });
}

for (const skip of [true, false]) {
  const when = skip ? 'right after a skip' : 'while the intro still plays';
  test(`a move ${when} ends with every piece in place`, async ({ page }) => {
    await keepPieces(page);
    await holdHalfway(page);
    await open(page, { stay: true });
    await expect(cover(page)).toBeVisible({ timeout: 30_000 });
    // Pieces are still in the air, and the move comes before the next frame
    const flying = await page.evaluate(async (key) => {
      while (!window.pieces.children.some(({ position }) => position.y > 0)) {
        await new Promise(requestAnimationFrame);
      }
      const count = window.pieces.children.filter(({ position }) => position.y > 0).length;
      if (key) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      for (const name of ['e2', 'e4']) document.querySelector(`[data-square="${name}"]`).click();
      return count;
    }, skip);
    expect(flying).toBeGreaterThan(0);
    await expect(cover(page)).toHaveCount(0);

    // The computer replies as well, and then everything stands still
    await expect(moves(page)).toHaveCount(2, { timeout: 30_000 });
    const misplaced = () =>
      page.evaluate(async () => {
        const { squarePosition } = await import('/src/scene/board.js');
        return window.pieces.children.filter(({ position, scale, visible, userData }) => {
          const { x, z } = squarePosition(userData.square);
          const isHome = position.x === x && position.y === 0 && position.z === z;
          return !visible || !isHome || scale.x !== 1 || scale.y !== 1;
        }).length;
      });
    await expect.poll(misplaced, { timeout: 30_000 }).toBe(0);
    expect(await page.evaluate(() => window.pieces.children.length)).toBe(32);
  });
}

test('a saved game bypasses the intro, also before its first move', async ({ page }) => {
  await openSaved(page, 'e2e4 e7e5');
  await open(page);
  await expect(scene(page)).toBeVisible({ timeout: 30_000 });
  expect(await count(page, 'intros')).toBe(0);
  await expect(moves(page)).toHaveText(['e4', 'e5']);

  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('halftone-chess:game'));
    localStorage.setItem('halftone-chess:game', JSON.stringify({ ...save, moves: [] }));
  });
  await page.reload();
  await expect(scene(page)).toBeVisible({ timeout: 30_000 });
  expect(await count(page, 'intros')).toBe(0);
  await expect(moves(page)).toHaveCount(0);
});

for (const [name, storage] of [['', true], [' and storage is blocked', false]]) {
  test(`no intro over a game that began while 3D was loading${name}`, async ({ page }) => {
    if (!storage) {
      await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new Error('Blocked');
          },
        });
      });
    }
    const load = await holdLoading(page);
    await open(page);
    await startTwoPlayers(page);
    await expect(title(page)).toHaveText('White to move');
    load();
    await expect(scene(page)).toBeVisible({ timeout: 30_000 });
    expect(await count(page, 'intros')).toBe(0);
  });
}

test('no intro after a move that was undone while 3D was loading', async ({ page }) => {
  const load = await holdLoading(page);
  await open(page);
  await square(page, 'e2').click();
  await square(page, 'e4').click();
  await expect(moves(page).first()).toHaveText('e4');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(moves(page)).toHaveCount(0);
  load();
  await expect(scene(page)).toBeVisible({ timeout: 30_000 });
  expect(await count(page, 'intros')).toBe(0);
});

test('a held key only skips, and F5 is left to the browser', async ({ page }) => {
  await open(page, { stay: true });
  await expect(cover(page)).toBeVisible({ timeout: 30_000 });
  // Playwright sends F5 to the page only, so look at what the page did with it
  const isLeftAlone = await page.evaluate(() =>
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'F5', bubbles: true, cancelable: true }),
    ),
  );
  expect(isLeftAlone).toBe(true);
  await expect(cover(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'New game' }).focus();
  // A second "down" without an "up" is a repeat
  for (let i = 0; i < 3; i += 1) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(cover(page)).toHaveCount(0);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog[open]')).toHaveCount(1);
});

test('no intro with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(scene(page)).toBeVisible({ timeout: 30_000 });
  expect(await count(page, 'intros')).toBe(0);
  await playsE4(page);
});

test('no intro on the flat board', async ({ page }) => {
  await page.route('**/board3d.js', (route) => route.abort());
  await open(page);
  await expect(page.locator('body')).toHaveAttribute('data-board', 'flat');
  expect(await count(page, 'intros')).toBe(0);
  await square(page, 'e2').click();
  await square(page, 'e4').click();
  await expect(moves(page).first()).toHaveText('e4');
});

test('the game can be played when the drawing of the intro stops', async ({ page }) => {
  // Every frame of the scene fails from the start of the intro
  await page.route('**/src/scene/intro.js', async (route) => {
    await route.fulfill({
      contentType: 'text/javascript',
      body: `export const INTRO_TIME = 2;
        export const dropPieces = () => {};
        export const swingCamera = () => { throw new Error('Broken intro'); };`,
    });
  });
  await open(page);
  await expect(scene(page)).toBeVisible({ timeout: 30_000 });
  await expect(cover(page)).toHaveCount(0, { timeout: 30_000 });
  await playsE4(page);
});
