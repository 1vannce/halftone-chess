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
    { version: 1, settings, moves: moveList.split(' ') },
  );
  await page.goto(PAGE);
}
