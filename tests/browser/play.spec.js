// Plays the game in a real browser. The page is served straight from the repo
// files, so no server is needed.

import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';

const PAGE = 'http://halftone-chess.test/';
const root = fileURLToPath(new URL('../../', import.meta.url));

let pageErrors;

test.beforeEach(async ({ context, page }) => {
  await context.route('**/*', (route) => {
    const { origin, pathname } = new URL(route.request().url());
    // Nothing comes from the network, not even the fonts
    if (`${origin}/` !== PAGE) return route.abort();
    return route.fulfill({ path: root + (pathname === '/' ? 'index.html' : pathname.slice(1)) });
  });
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
});

test.afterEach(() => expect(pageErrors).toEqual([]));

const square = (page, name) => page.locator(`[data-square="${name}"]`);
const title = (page) => page.locator('#status-title');
const moves = (page) => page.locator('#moves span');

// Clicks through moves written as 'e2e4 e7e5'
async function play(page, text) {
  for (const move of text.split(' ')) {
    await square(page, move.slice(0, 2)).click();
    await square(page, move.slice(2, 4)).click();
  }
}

async function startTwoPlayers(page) {
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('radio', { name: 'A friend here' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
}

// Opens the page with a game that is already under way
async function openSaved(page, moveList, settings = { mode: 'two-player' }) {
  await page.addInitScript(
    (save) => {
      localStorage.getItem('halftone-chess:game') ??
        localStorage.setItem('halftone-chess:game', JSON.stringify(save));
    },
    { version: 1, settings, moves: moveList.split(' ') },
  );
  await page.goto(PAGE);
}

test('plays moves, survives a reload and goes on', async ({ page }) => {
  await page.goto(PAGE);
  await startTwoPlayers(page);
  await play(page, 'e2e4 d7d5 e4d5');
  await expect(moves(page)).toHaveText(['e4', 'd5', 'exd5']);

  await page.reload();
  await expect(moves(page)).toHaveText(['e4', 'd5', 'exd5']);
  await expect(title(page)).toHaveText('Black to move');
  await expect(square(page, 'd5')).toHaveAccessibleName('d5, white pawn');

  await play(page, 'd8d5');
  await expect(moves(page)).toHaveText(['e4', 'd5', 'exd5', 'Qxd5']);
});

test('shows legal moves, and ignores illegal ones', async ({ page }) => {
  await openSaved(page, 'e2e4 d7d5');

  await square(page, 'e4').click();
  await expect(page.locator('.can-move')).toHaveCount(1);
  await expect(page.locator('.can-capture')).toHaveCount(1);
  await expect(square(page, 'd5')).toHaveAccessibleName('d5, black pawn, can capture');

  await square(page, 'a5').click();
  await expect(page.locator('.can-move, .can-capture')).toHaveCount(0);
  await square(page, 'd5').click();
  await expect(page.locator('.can-move, .can-capture')).toHaveCount(0);
  await expect(moves(page)).toHaveCount(2);
});

test('plays a full game with the keyboard alone', async ({ page }) => {
  await page.goto(PAGE);

  const press = async (...keys) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  const tabTo = async (locator) => {
    for (let i = 0; i < 12; i += 1) {
      if (await locator.evaluate((element) => element === document.activeElement)) return;
      await press('Tab');
    }
    throw new Error('The Tab key never got there');
  };
  // Walks from the focused square with the arrow keys, on a board that may be turned
  const goTo = async (name) => {
    const at = await page.evaluate(() => document.activeElement.dataset.square);
    const top = await page.locator('.grid button').first().getAttribute('data-square');
    const side = top === 'a8' ? 1 : -1;
    const files = (name.charCodeAt(0) - at.charCodeAt(0)) * side;
    const ranks = (name[1] - at[1]) * side;
    await press(...Array(Math.abs(files)).fill(files > 0 ? 'ArrowRight' : 'ArrowLeft'));
    await press(...Array(Math.abs(ranks)).fill(ranks > 0 ? 'ArrowUp' : 'ArrowDown'));
    await expect(square(page, name)).toBeFocused();
  };

  await tabTo(page.getByRole('button', { name: 'New game' }));
  await press('Enter');
  await tabTo(page.getByRole('radio', { name: 'Computer' }));
  await press('ArrowRight');
  await tabTo(page.getByRole('button', { name: 'Start game' }));
  await press('Enter');
  await expect(title(page)).toHaveText('White to move');
  await expect(square(page, 'e2')).toBeFocused();

  for (const move of ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']) {
    await goTo(move.slice(0, 2));
    await press('Enter');
    await goTo(move.slice(2, 4));
    await press('Space');
  }
  await expect(title(page)).toHaveText('Checkmate');
  await expect(page.locator('#status-detail')).toHaveText('White wins.');
  await expect(page.getByRole('status')).toContainText('White queen takes pawn on f7. Checkmate');

  await press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'Play again' })).toBeFocused();
  await press('Enter');
  await expect(square(page, 'f7')).toBeFocused();
  await expect(moves(page)).toHaveCount(0);
  await expect(title(page)).toHaveText('White to move');
});

test('asks what a pawn becomes, and cancelling leaves it in place', async ({ page }) => {
  await openSaved(page, 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6');
  const picker = page.getByRole('dialog', { name: 'Promote your pawn' });

  await play(page, 'b7a8');
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await play(page, 'b7a8');
  await picker.getByRole('button', { name: 'Cancel' }).click();
  await expect(square(page, 'b7')).toHaveAccessibleName('b7, white pawn');
  await expect(moves(page)).toHaveCount(8);

  await play(page, 'b7a8');
  await picker.getByRole('button', { name: 'knight' }).click();
  await expect(square(page, 'a8')).toHaveAccessibleName('a8, white knight');
  await expect(moves(page).last()).toHaveText('bxa8=N');
});

test('the computer replies, and undo goes back to the player', async ({ page }) => {
  await page.goto(PAGE);
  await play(page, 'e2e4');
  await expect(title(page)).toHaveText('Computer is thinking');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(title(page)).toHaveText('Your move');
  await expect(moves(page)).toHaveCount(0);

  await play(page, 'd2d4');
  await expect(moves(page)).toHaveCount(2);
  await expect(moves(page).first()).toHaveText('d4');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(moves(page)).toHaveCount(0);
});

test('the computer opens when the player picks Black', async ({ page }) => {
  await page.goto(PAGE);
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('radio', { name: 'Black' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();

  await expect(moves(page)).toHaveCount(1);
  await expect(page.locator('.grid button').first()).toHaveAttribute('data-square', 'h1');
  await play(page, 'e7e5');
  await expect(moves(page).nth(1)).toHaveText('e5');
});

test('Hard thinks in a worker, and can be stopped', async ({ page }) => {
  await page.goto(PAGE);
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('radio', { name: 'Hard' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('#far-player')).toContainText('Computer, hard');

  await play(page, 'e2e4');
  await expect.poll(() => page.workers().length).toBe(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(title(page)).toHaveText('Your move');

  await play(page, 'd2d4');
  await expect(moves(page)).toHaveCount(2);
  // None would be left if the page had to think by itself
  await expect.poll(() => page.workers().length).toBe(1);
});

test('the board turns between two players unless that is off', async ({ page }) => {
  await openSaved(page, 'e2e4');
  const topLeft = page.locator('.grid button').first();

  await expect(topLeft).toHaveAttribute('data-square', 'h1');
  await page.getByRole('switch', { name: 'Turn the board' }).uncheck();
  await expect(topLeft).toHaveAttribute('data-square', 'a8');
  await page.reload();
  await expect(topLeft).toHaveAttribute('data-square', 'a8');
});

test('arrows with Alt, Ctrl or Cmd are left to the browser', async ({ page }) => {
  await page.goto(PAGE);
  await square(page, 'e2').focus();
  const isStopped = (key, modifier) =>
    square(page, 'e2').evaluate(
      (cell, options) => !cell.dispatchEvent(new KeyboardEvent('keydown', options)),
      { key, bubbles: true, cancelable: true, ...(modifier && { [modifier]: true }) },
    );

  for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
    expect(await isStopped('ArrowLeft', modifier)).toBe(false);
    await expect(square(page, 'e2')).toBeFocused();
  }
  expect(await isStopped('ArrowLeft')).toBe(true);
  await expect(square(page, 'd2')).toBeFocused();
});

test('15 captured pieces fit on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  // The white rook takes every black pawn while the black king steps aside
  const path = 'a5 b5 c5 d5 e5 f5 g5 h5 h4 g4 f4 e4 d4 c4 b4 a4'.split(' ');
  const moveList = path
    .slice(1)
    .flatMap((to, i) => [path[i] + to, i % 2 ? 'b1c1' : 'c1b1'])
    .slice(0, -1);
  await openSaved(page, moveList.join(' '), {
    playerColor: 'b',
    level: 'medium',
    startFen: '7K/8/8/Rppppppp/pppppppp/1PP5/8/2k5 w - - 0 1',
  });

  await expect(page.locator('#far-player')).toContainText('Computer, medium');
  await expect(page.locator('#far-player .piece')).toHaveCount(15);
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBe(0);
});

test('works when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Blocked');
      },
    });
  });
  await page.goto(PAGE);
  await page.getByRole('button', { name: 'Switch to day' }).click();
  await startTwoPlayers(page);
  await play(page, 'e2e4 e7e5');
  await expect(moves(page)).toHaveText(['e4', 'e5']);
});

test('takes the game over from the last version of an artifact', async ({ page }) => {
  // A stand-in for the reload handoff that Claude artifacts have
  await page.addInitScript(() => {
    window.claude = {
      hot: {
        snapshot: (take) => (window.takeSnapshot = take),
        ready: (start) =>
          start({ game: { version: 1, settings: { mode: 'two-player' }, moves: ['c2c4'] } }),
      },
    };
  });
  await page.goto(PAGE);
  await expect(moves(page)).toHaveText(['c4']);
  await play(page, 'e7e5');
  expect(await page.evaluate(() => window.takeSnapshot().game.moves)).toEqual(['c2c4', 'e7e5']);
});
