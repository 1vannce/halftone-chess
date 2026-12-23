// Shared by the browser tests. The page is served straight from the repo files,
// so no server is needed.

import { fileURLToPath } from 'node:url';

import { test as base, expect } from '@playwright/test';

export { expect };

export const PAGE = 'http://halftone-chess.test/';
const root = fileURLToPath(new URL('../../', import.meta.url));

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('**/*', (route) => {
      const { origin, pathname } = new URL(route.request().url());
      // Nothing comes from the network, not even the fonts
      if (`${origin}/` !== PAGE) return route.abort();
      return route.fulfill({ path: root + (pathname === '/' ? 'index.html' : pathname.slice(1)) });
    });
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await use(page);
    expect(pageErrors).toEqual([]);
  },
});

export const square = (page, name) => page.locator(`[data-square="${name}"]`);
export const title = (page) => page.locator('#status-title');
export const moves = (page) => page.locator('#moves span');

export async function startTwoPlayers(page) {
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('radio', { name: 'A friend here' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
}

// Opens the page with a game that is already under way
export async function openSaved(page, moveList, settings = { mode: 'two-player' }) {
  await page.addInitScript(
    (save) => {
      localStorage.getItem('halftone-chess:game') ??
        localStorage.setItem('halftone-chess:game', JSON.stringify(save));
    },
    { version: 1, settings, moves: moveList.split(' ').filter(Boolean) },
  );
  await page.goto(PAGE);
}

// Puts the group that holds the 3D pieces in window.pieces. Call before opening the page.
export async function keepPieces(page) {
  await page.route('**/board3d.js', async (route) => {
    // Before the 3D board makes the group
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
}

// Opens a saved game in 3D with a clock that the test moves, so a slow computer does
// not change the result. The pieces are then in window.pieces.
export async function startOnClock(page, moveList, settings) {
  await page.clock.install();
  await keepPieces(page);
  await openSaved(page, moveList, settings);
  await expect(page.locator('#scene')).toBeVisible({ timeout: 30_000 });
  await page.clock.pauseAt(Date.now() + 60_000);
}

export async function playOnClock(page, from, to) {
  for (const name of [from, to]) await square(page, name).dispatchEvent('click');
}
