// Checks that the 3D pieces watch a move, and only a move.

import { PAGE, expect, moves, openSaved, square, test } from './page.js';

// Drawing without a graphics card is slow
test.describe.configure({ timeout: 60_000 });

// Goes on by a few frames of a tenth of a second and returns the largest turn
// of any pair of eyes, and how far closed the most closed pair is.
async function eyesAfter(page, frames) {
  for (let i = 0; i < frames; i += 1) await page.clock.fastForward(100);
  return page.evaluate(() => {
    const eyes = window.pieces.children.map((piece) => piece.children[1]);
    return {
      turn: Math.max(...eyes.map(({ rotation }) => Math.abs(rotation.y))),
      closed: Math.max(...eyes.map(({ scale }) => 1 - scale.y)),
    };
  });
}

async function start(page, moveList) {
  // The test moves the clock, so a slow computer does not change the result
  await page.clock.install();
  await page.route('**/board3d.js', async (route) => {
    // Keeps the group that holds the pieces, before the 3D board makes it
    await page.evaluate(async () => {
      const { Group } = await import('/vendor/three/three.module.js');
      const { add } = Group.prototype;
      Group.prototype.add = function (...parts) {
        if (parts[0].parent !== this && parts[0].children.length === 2) window.pieces = this;
        return add.apply(this, parts);
      };
    });
    await route.fallback();
  });
  if (moveList) await openSaved(page, moveList);
  else await page.goto(PAGE);
  await expect(page.locator('#scene')).toBeVisible({ timeout: 30_000 });
  await page.clock.pauseAt(Date.now() + 60_000);
}

async function play(page, from, to) {
  for (const name of [from, to]) await square(page, name).dispatchEvent('click');
}

test('eyes watch a move, but not a load, an undo or a new game', async ({ page }) => {
  await start(page, 'e2e4 e7e5');
  expect((await eyesAfter(page, 3)).turn).toBe(0);

  await play(page, 'd2', 'd4');
  await expect(moves(page)).toHaveCount(3);
  expect((await eyesAfter(page, 5)).turn).toBeGreaterThan(0.5);
  expect((await eyesAfter(page, 15)).turn).toBeLessThan(0.02);

  // An undo right after a move stops the watching
  await play(page, 'e5', 'd4');
  await eyesAfter(page, 3);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(moves(page)).toHaveCount(3);
  expect((await eyesAfter(page, 6)).turn).toBeLessThan(0.02);

  await play(page, 'e5', 'd4');
  await eyesAfter(page, 3);
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(moves(page)).toHaveCount(0);
  expect((await eyesAfter(page, 6)).turn).toBeLessThan(0.02);
});

test('eyes open and look ahead when reduced motion is switched on', async ({ page }) => {
  await start(page, 'e2e4 e7e5');
  await play(page, 'd2', 'd4');
  await expect(moves(page)).toHaveCount(3);
  // Stop in the middle of a glance
  expect((await eyesAfter(page, 5)).turn).toBeGreaterThan(0.5);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await eyesAfter(page, 1)).toEqual({ turn: 0, closed: 0 });
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('eyes stay open and still', async ({ page }) => {
    await start(page, 'e2e4 e7e5');
    await play(page, 'd2', 'd4');
    await expect(moves(page)).toHaveCount(3);
    for (let i = 0; i < 10; i += 1) {
      expect(await eyesAfter(page, 2)).toEqual({ turn: 0, closed: 0 });
    }
  });
});
