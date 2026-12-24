// The check signal and the end of a game, on the flat board and on the 3D board.

import {
  expect,
  moves,
  openSaved,
  playOnClock,
  ready,
  square,
  startOnClock,
  stopClock,
  test,
  title,
} from './page.js';

const word = (page) => page.locator('#ending');
const status = (page) => page.locator('#status-detail');
const playAgain = (page) => page.getByRole('button', { name: 'Play again' });

// Positions for the kinds of endings, as [start, moves before, last move, what it says]
const MATE = 'Checkmate';
const DRAW = 'Draw';
const START = undefined; // the normal start of a game
const ENDINGS = {
  'checkmate by White with a capture': [START, 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6', 'h5f7', MATE, 'White wins.'],
  'checkmate by Black': [START, 'f2f3 e7e5 g2g4', 'd8h4', MATE, 'Black wins.'],
  'checkmate by a promotion': ['6k1/P4ppp/8/8/8/8/8/K7 w - - 0 1', '', 'a7a8Queen', MATE, 'White wins.'],
  'checkmate by a capture with promotion': ['k7/8/8/8/8/8/p4PPP/1N4K1 b - - 0 1', '', 'a2b1Rook', MATE, 'Black wins.'],
  'checkmate by en passant for White': ['3rkr2/3p1p2/8/4P3/8/7B/8/4R1K1 b - - 0 1', 'd7d5', 'e5d6', MATE, 'White wins.'],
  'checkmate by en passant for Black': ['4r1k1/8/7b/8/4p3/8/3P1P2/3RKR2 w - - 0 1', 'd2d4', 'e4d3', MATE, 'Black wins.'],
  'checkmate by castling on the king side': ['5k2/R7/8/1B6/2B5/8/8/4K2R w K - 0 1', '', 'e1g1', MATE, 'White wins.'],
  'checkmate by castling on the queen side': ['r3k3/8/8/6b1/1b6/8/7r/3K4 b q - 0 1', '', 'e8c8', MATE, 'Black wins.'],
  stalemate: ['7k/5K2/8/8/8/8/6Q1/8 w - - 0 1', '', 'g2g6', DRAW, 'Stalemate. Black has no legal move and is not in check.'],
  'the same position three times': [START, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1', 'f6g8', DRAW, 'The same position came up three times.'],
  'the 50-move rule': ['7k/8/8/8/8/8/R7/K7 w - - 99 60', '', 'a2b2', DRAW, '50 moves by each side with no capture or pawn move.'],
  'a king against a king': ['7k/8/8/8/8/1p6/K7/8 w - - 0 1', '', 'a2b3', DRAW, 'Neither side has enough pieces left to checkmate.'],
  'a king and a bishop against a king': ['7k/8/8/8/8/1p6/K5B1/8 w - - 0 1', '', 'a2b3', DRAW, 'Neither side has enough pieces left to checkmate.'],
  'a king and a knight against a king': ['7k/8/8/8/8/1p6/K5N1/8 w - - 0 1', '', 'a2b3', DRAW, 'Neither side has enough pieces left to checkmate.'],
  'bishops on the same color': ['5b1k/8/8/8/8/1p6/K6B/8 w - - 0 1', '', 'a2b3', DRAW, 'Neither side has enough pieces left to checkmate.'],
};

const SIZES = [[320, 568], [390, 844], [568, 320], [640, 360], [844, 390], [1280, 800]];

const settingsFor = (startFen) => ({ mode: 'two-player', ...(startFen && { startFen }) });

async function playLast(page, move) {
  await playOnClock(page, move.slice(0, 2), move.slice(2, 4));
  if (move[4]) await page.getByRole('button', { name: move.slice(4) }).click();
}

test.describe('on the flat board', () => {
  test.beforeEach(({ page }) => page.route('**/board3d.js', (route) => route.abort()));

  for (const [name, [startFen, before, last, big, small]] of Object.entries(ENDINGS)) {
    test(`${name} ends the game`, async ({ page }) => {
      await page.clock.install();
      await openSaved(page, before, settingsFor(startFen));
      await expect(square(page, 'e2')).toBeVisible();
      await stopClock(page);
      await expect(word(page)).toHaveCount(0);
      await playLast(page, last);
      await expect(word(page)).toHaveText(big + small);
      await expect(title(page)).toHaveText(big);
      await expect(status(page)).toHaveText(small);
      await expect(page.locator('.can-move, .can-capture')).toHaveCount(0);
      await page.clock.fastForward(4000);
      await expect(word(page)).toHaveCount(0);

      // A loaded game that is over does not show the word again
      await page.reload();
      await expect(title(page)).toHaveText(big);
      await expect(word(page)).toHaveCount(0);
      await playAgain(page).click();
      await expect(playAgain(page)).toBeHidden();
      await expect(moves(page)).toHaveCount(0);
    });
  }

  test('the buttons work while the big word shows, and a key closes it', async ({ page }) => {
    await page.clock.install();
    await openSaved(page, 'f2f3 e7e5 g2g4', { mode: 'two-player' });
    await expect(square(page, 'e2')).toBeVisible();
    await stopClock(page);
    const undo = page.getByRole('button', { name: 'Undo' });
    const mate = () => playLast(page, 'd8h4');

    await mate();
    await undo.click();
    await expect(word(page)).toHaveCount(0);
    await expect(title(page)).toHaveText('Black to move');
    await mate();
    await expect(word(page)).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(word(page)).toHaveCount(0);
    await undo.click();
    await mate();
    await expect(word(page)).toBeVisible();
    await playAgain(page).click();
    await expect(word(page)).toHaveCount(0);
    await expect(moves(page)).toHaveCount(0);
  });

  const TWO_ENDS = ['checkmate by Black', 'a king against a king'];
  // The panels as they sit around each board
  const LAYOUTS = ['flat', '3d'];
  const lookLike = (page, board) =>
    page.evaluate((name) => (document.body.dataset.board = name), board);
  const topId = (page, x, y) =>
    page.evaluate(([left, top]) => document.elementFromPoint(left, top).closest('[id]').id, [x, y]);

  for (const hasTouch of [false, true]) {
    test.describe(hasTouch ? 'with a finger' : 'with a mouse', () => {
      test.use({ hasTouch, viewport: { width: 1280, height: 800 } });
      const tap = (page, x, y) =>
        hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
      const middleOf = async (locator) => {
        const { x, y, width, height } = await locator.boundingBox();
        return [x + width / 2, y + height / 2];
      };

      for (const board of LAYOUTS) {
        for (const name of TWO_ENDS) {
          test(`taps on the big word only close it, ${name}, ${board} board`, async ({ page }) => {
            const [startFen, before, last] = ENDINGS[name];
            const undo = page.getByRole('button', { name: 'Undo' });
            await page.clock.install();
            await openSaved(page, before, settingsFor(startFen));
            await expect(square(page, 'e2')).toBeVisible();
            await stopClock(page);
            await lookLike(page, board);
            await playLast(page, last);

            // A double tap and a slow third one, over the switch if the word covers it
            const turnBoard = page.locator('#turn-board');
            let place = await middleOf(turnBoard);
            if ((await topId(page, ...place)) !== 'ending') {
              place = await middleOf(page.locator('#ending .word'));
            }
            for (const wait of [200, 200, 500]) {
              expect(await topId(page, ...place)).toBe('ending');
              await tap(page, ...place);
              await expect(word(page)).toHaveCSS('opacity', '0');
              await page.clock.fastForward(wait);
            }
            await expect(word(page)).toHaveCount(0);
            await expect(turnBoard).toBeChecked();

            // The word stays under a finger, also when its time is up, and goes after it lifts
            await undo.click();
            await playLast(page, last);
            await page.mouse.move(...place);
            await page.mouse.down();
            await page.clock.fastForward(5000);
            await expect(word(page)).toHaveCount(1);
            await page.mouse.move(5, 5);
            await page.mouse.up();
            await page.clock.fastForward(500);
            await expect(word(page)).toHaveCount(0);

            // Play again works right after a tap on the word
            await undo.click();
            await playLast(page, last);
            await tap(page, ...place);
            await tap(page, ...(await middleOf(playAgain(page))));
            await expect(word(page)).toHaveCount(0);
            await expect(playAgain(page)).toBeHidden();
          });
        }
      }
    });
  }

  for (const name of TWO_ENDS) {
    test(`nothing covers Play again on any screen, ${name}`, async ({ page }) => {
      const [startFen, before, last] = ENDINGS[name];
      await page.clock.install();
      await openSaved(page, before, settingsFor(startFen));
      await expect(square(page, 'e2')).toBeVisible();
      await stopClock(page);
      await playLast(page, last);
      await expect(word(page)).toHaveCount(1);
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        for (const board of LAYOUTS) {
          await lookLike(page, board);
          const box = await playAgain(page).boundingBox();
          for (const x of [0.1, 0.5, 0.9]) {
            for (const y of [0.1, 0.5, 0.9]) {
              const id = await topId(page, box.x + box.width * x, box.y + box.height * y);
              expect(id, `${board} at ${width}`).toBe('play-again');
            }
          }
        }
      }
    });
  }

  test('the big word fits on every screen, and never on top of Play again', async ({ page }) => {
    await page.clock.install();
    await openSaved(page, 'f2f3 e7e5 g2g4', { mode: 'two-player' });
    await expect(square(page, 'e2')).toBeVisible();
    await stopClock(page);
    await playLast(page, 'd8h4');
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      // Fonts differ from computer to computer
      for (const font of ['system-ui', 'DejaVu Sans', 'monospace']) {
        await page.evaluate((name) => (document.body.style.fontFamily = name), font);
        const box = await page.locator('#ending .word').boundingBox();
        expect(box.x, `${font} at ${width}`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${font} at ${width}`).toBeLessThanOrEqual(width);
        // With the panels as they sit around the 3D board
        await page.evaluate(() => (document.body.dataset.board = '3d'));
        const button = await playAgain(page).boundingBox();
        const big = await page.locator('#ending .word').boundingBox();
        expect(button.y + button.height, `${font} at ${width}`).toBeLessThanOrEqual(big.y);
        const bar = await page.locator('nav').boundingBox();
        const isApart = bar.y >= big.y + big.height || bar.y + bar.height <= big.y;
        expect(isApart, `bar, ${font} at ${width}`).toBe(true);
      }
    }
  });
});

test.describe('on the 3D board', () => {
  test.describe.configure({ timeout: 180_000 });
  // These tests look at the pieces and the page, never at the picture
  test.use({ drawing: false });

  const BEFORE = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6';

  async function run(page, ms) {
    for (let time = 0; time < ms; time += 100) await page.clock.fastForward(100);
  }

  // How the black king is: 'standing', 'lying', 'moving' or 'gone'. Also the number of
  // pieces, and if the ring of dots is on its way.
  const scene = (page) =>
    page.evaluate(async () => {
      const { halftone } = await import('/src/scene/halftone.js');
      const { squarePosition } = await import('/src/scene/board.js');
      const pieces = window.pieces.children;
      const king = pieces.find(({ userData }) => userData.type === 'k' && userData.color === 'b');
      const { x } = squarePosition(king.userData.square);
      let pose = 'moving';
      if (!king.visible) pose = 'gone';
      else if (king.rotation.z === 0 && king.position.x === x) pose = 'standing';
      else if (king.rotation.z === -Math.PI / 2) pose = 'lying';
      return { king: pose, pieces: pieces.length, sweep: halftone.sweep.value.z > 0 };
    });

  const STANDING = { king: 'standing', pieces: 31, sweep: false };
  const GONE = { king: 'gone', pieces: 31, sweep: false };

  test('the finale waits for the landing, and an undo brings the king back', async ({ page }) => {
    await startOnClock(page, BEFORE);
    const undo = page.getByRole('button', { name: 'Undo' });
    await playLast(page, 'h5f7');
    await expect(playAgain(page)).toBeVisible();
    // The pawn it takes is still there while the queen is in the air
    await run(page, 300);
    expect(await scene(page)).toEqual({ ...STANDING, pieces: 32 });
    await run(page, 500);
    expect(await scene(page)).toEqual(STANDING);
    await expect(word(page)).toHaveCount(0);
    await run(page, 1500);
    expect(await scene(page)).toEqual({ king: 'gone', pieces: 31, sweep: true });
    await run(page, 600);
    await expect(word(page)).toHaveText('CheckmateWhite wins.');
    await run(page, 4000);
    await expect(word(page)).toHaveCount(0);
    expect(await scene(page)).toEqual(GONE);

    await undo.click();
    await run(page, 100);
    expect(await scene(page)).toEqual({ ...STANDING, pieces: 32 });

    // An undo while the king falls, and one while the dots sweep
    for (const time of [1500, 2300]) {
      await playLast(page, 'h5f7');
      await run(page, time);
      expect((await scene(page)).king).not.toBe('standing');
      await undo.click();
      await run(page, 100);
      expect(await scene(page)).toEqual({ ...STANDING, pieces: 32 });
      await run(page, 3000);
      await expect(word(page)).toHaveCount(0);
    }

    await playLast(page, 'h5f7');
    await run(page, 1500);
    await playAgain(page).click();
    await run(page, 3000);
    expect(await scene(page)).toEqual({ ...STANDING, pieces: 32 });
    await expect(word(page)).toHaveCount(0);
  });

  test.describe('with real drawing', () => {
    // This one takes 3D away and gives it back, so it also draws
    test.use({ drawing: true });

    test('other changes in the middle of the finale leave the end right', async ({ page }) => {
      await startOnClock(page, BEFORE);
      await playLast(page, 'h5f7');
      await run(page, 1500);
      await page.getByRole('button', { name: 'Switch to day' }).click();
      await page.getByRole('button', { name: 'Top' }).click();
      await page.locator('#turn-board').click();
      await page.setViewportSize({ width: 844, height: 390 });
      await run(page, 100);
      expect((await scene(page)).king).not.toBe('standing');
      // A long time in a hidden tab counts as one frame
      await page.clock.fastForward(60_000);
      await expect(word(page)).toHaveCount(0);

      // The flat board takes over, and the end still comes
      await page.evaluate(() => {
        const context = document.querySelector('#scene').getContext('webgl2');
        window.graphics = context.getExtension('WEBGL_lose_context');
        window.graphics.loseContext();
      });
      await expect(page.locator('#scene')).toBeHidden();
      await run(page, 1500);
      await expect(word(page)).toBeVisible();
      await page.evaluate(() => window.graphics.restoreContext());
      await ready(page);
      await run(page, 4000);
      await expect(word(page)).toHaveCount(0);
      expect(await scene(page)).toEqual(GONE);
      await expect(playAgain(page)).toBeVisible();
    });
  });

  test('a finished game that is loaded shows the king on its side', async ({ page }) => {
    await startOnClock(page, `${BEFORE} h5f7`);
    await run(page, 300);
    expect(await scene(page)).toEqual({ king: 'lying', pieces: 31, sweep: false });
    await run(page, 3000);
    await expect(word(page)).toHaveCount(0);
    await playAgain(page).click();
    await run(page, 100);
    expect(await scene(page)).toEqual({ ...STANDING, pieces: 32 });
  });

  test('a draw only shows the word, after the landing', async ({ page }) => {
    const [startFen, before, last, big, small] = ENDINGS['a king against a king'];
    await startOnClock(page, before, settingsFor(startFen));
    await playLast(page, last);
    await run(page, 300);
    await expect(word(page)).toHaveCount(0);
    await run(page, 1000);
    await expect(word(page)).toHaveText(big + small);
    expect(await scene(page)).toEqual({ king: 'standing', pieces: 2, sweep: false });
    const { x, y, width, height } = await word(page).locator('.word').boundingBox();
    await page.mouse.dblclick(x + width / 2, y + height / 2);
    await run(page, 500);
    await expect(word(page)).toHaveCount(0);
    await playAgain(page).click();
    await expect(playAgain(page)).toBeHidden();
  });

  test('a king in check shivers once and the game goes on', async ({ page }) => {
    await startOnClock(page, 'e2e4 f7f6');
    await playLast(page, 'd1h5');
    await expect(status(page)).toHaveText('Black is in check.');
    await run(page, 300);
    expect((await scene(page)).king).toBe('standing');
    await run(page, 800);
    expect((await scene(page)).king).toBe('moving');
    await run(page, 1000);
    expect((await scene(page)).king).toBe('standing');
    await playLast(page, 'g7g6');
    await expect(status(page)).toBeHidden();
    await expect(moves(page)).toHaveCount(4);
  });

  test.describe('with reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });

    test('a king in check stands still', async ({ page }) => {
      await startOnClock(page, 'e2e4 f7f6');
      await playLast(page, 'd1h5');
      await run(page, 300);
      await expect(status(page)).toHaveText('Black is in check.');
      expect((await scene(page)).king).toBe('standing');
    });

    test('the king lies down at once and the word stands still', async ({ page }) => {
      await startOnClock(page, BEFORE);
      await playLast(page, 'h5f7');
      await run(page, 200);
      expect(await scene(page)).toEqual({ king: 'lying', pieces: 31, sweep: false });
      await expect(word(page)).toHaveCSS('animation-name', 'none');
      await run(page, 4000);
      await expect(word(page)).toHaveCount(0);
      expect((await scene(page)).king).toBe('lying');
    });
  });
});
