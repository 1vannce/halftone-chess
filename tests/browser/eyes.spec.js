// Checks that the 3D pieces watch a move, and only a move.

import { expect, moves, playOnClock, startOnClock, test } from './page.js';

test.describe.configure({ timeout: 60_000 });

// These tests look at the pieces and the page, never at the picture
test.use({ drawing: false });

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

test('eyes watch a move, but not a load, an undo or a new game', async ({ page }) => {
  await startOnClock(page, 'e2e4 e7e5');
  expect((await eyesAfter(page, 3)).turn).toBe(0);

  await playOnClock(page, 'd2', 'd4');
  await expect(moves(page)).toHaveCount(3);
  expect((await eyesAfter(page, 5)).turn).toBeGreaterThan(0.5);
  expect((await eyesAfter(page, 15)).turn).toBeLessThan(0.02);

  // An undo right after a move stops the watching
  await playOnClock(page, 'e5', 'd4');
  await eyesAfter(page, 3);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(moves(page)).toHaveCount(3);
  expect((await eyesAfter(page, 6)).turn).toBeLessThan(0.02);

  await playOnClock(page, 'e5', 'd4');
  await eyesAfter(page, 3);
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(moves(page)).toHaveCount(0);
  expect((await eyesAfter(page, 6)).turn).toBeLessThan(0.02);
});

test('eyes open and look ahead when reduced motion is switched on', async ({ page }) => {
  await startOnClock(page, 'e2e4 e7e5');
  await playOnClock(page, 'd2', 'd4');
  await expect(moves(page)).toHaveCount(3);
  // Stop in the middle of a glance
  expect((await eyesAfter(page, 5)).turn).toBeGreaterThan(0.5);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await eyesAfter(page, 1)).toEqual({ turn: 0, closed: 0 });
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('eyes stay open and still', async ({ page }) => {
    await startOnClock(page, 'e2e4 e7e5');
    await playOnClock(page, 'd2', 'd4');
    await expect(moves(page)).toHaveCount(3);
    for (let i = 0; i < 10; i += 1) {
      expect(await eyesAfter(page, 2)).toEqual({ turn: 0, closed: 0 });
    }
  });
});
