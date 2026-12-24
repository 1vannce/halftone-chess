// Checks that the 3D board always ends up with the same pieces as the flat board,
// whatever moved and whatever came in between.

import { expect, moves, playOnClock, ready, square, startOnClock, test } from './page.js';

test.describe.configure({ timeout: 120_000 });

// These tests look at the pieces and the page, never at the picture
test.use({ drawing: false });

const TO_THE_END = 12; // frames, longer than any move takes

// Goes on by a few frames of a tenth of a second
async function run(page, frames) {
  for (let i = 0; i < frames; i += 1) await page.clock.fastForward(100);
}

// The pieces as lists such as "e4 white pawn", on the flat board and in 3D. A piece
// that is in the air, squashed or half gone does not match any square.
const boards = (page) =>
  page.evaluate(async () => {
    const { pieceKinds, pieceShape } = await import('/src/scene/piece-shapes.js');
    const { squareAt, squarePosition } = await import('/src/scene/board.js');
    const flat = [...document.querySelectorAll('[data-square]:has(.piece)')].map((cell) =>
      cell.getAttribute('aria-label').replace(',', '').replace(', in check', ''),
    );
    const pointsOf = (shape) => shape.attributes.position.count;
    const solid = window.pieces.children.map(({ position, scale, children: [body, eyes] }) => {
      const square = squareAt(position);
      const { x, z } = squarePosition(square);
      const isStill =
        position.x === x && position.y === 0 && position.z === z && scale.x === 1 && scale.y === 1;
      const kind = [...pieceKinds].find((name) => {
        const shape = pieceShape(name);
        return pointsOf(shape.body) === pointsOf(body.geometry) && shape.head === eyes.position.y;
      });
      const color = body.material.color.r > 0.2 ? 'white' : 'black';
      return `${isStill ? square : 'moving'} ${color} ${kind}`;
    });
    return { flat: flat.sort(), solid: solid.sort() };
  });

async function expectSame(page) {
  const { flat, solid } = await boards(page);
  expect(solid).toEqual(flat);
}

async function expectMoving(page) {
  const { solid } = await boards(page);
  expect(solid.join()).toContain('moving');
}

test('every kind of capture and castling ends right', async ({ page }) => {
  await startOnClock(page, 'e2e4 d7d5');
  const play = async (text, frames) => {
    for (const move of text.split(' ')) {
      const count = await moves(page).count();
      await playOnClock(page, move.slice(0, 2), move.slice(2, 4));
      if (move[4]) await page.getByRole('button', { name: move.slice(4) }).click();
      await expect(moves(page)).toHaveCount(count + 1);
      await run(page, frames);
    }
  };
  // Each capture and the castling end alone, and the moves before them are cut short
  const capture = async (move) => {
    await play(move, 2);
    await expectMoving(page);
    await run(page, TO_THE_END);
    await expectSame(page);
  };
  await capture('e4d5');
  await play('e7e5', 1);
  await capture('d5e6'); // en passant by White
  await capture('d8d2');
  await play('c1d2 a7a5 e6e7 a5a4 b2b4', 1);
  await capture('a4b3'); // en passant by Black
  await capture('e7f8Queen');
  await play('e8f8 g1f3 b3a2 f1e2', 1);
  await capture('a2b1Knight');
  await capture('e1g1');
});

test.describe('with real drawing', () => {
  // This one takes 3D away and gives it back, so it also draws
  test.use({ drawing: true });

  test('an undo, a new game and other changes during a move leave the pieces right', async ({ page }) => {
    await startOnClock(page, 'e2e4 d7d5');
    const capture = async () => {
      await playOnClock(page, 'e4', 'd5');
      await run(page, 2);
      await expectMoving(page);
    };
    const undo = page.getByRole('button', { name: 'Undo' });

    await capture();
    await undo.click();
    await run(page, 1);
    await expectSame(page);

    // The theme, the camera, the switch for turning the board, and a long time away
    await capture();
    await page.getByRole('button', { name: 'Switch to day' }).click();
    await page.getByRole('button', { name: 'Top' }).click();
    await page.locator('#turn-board').click();
    await run(page, 1);
    await expectMoving(page);
    await page.clock.fastForward(60_000);
    await run(page, TO_THE_END);
    await expectSame(page);

    // The browser takes 3D away and gives it back, and the game goes on in between
    await undo.click();
    await capture();
    await page.evaluate(() => {
      const context = document.querySelector('#scene').getContext('webgl2');
      window.graphics = context.getExtension('WEBGL_lose_context');
      window.graphics.loseContext();
    });
    await expect(page.locator('#scene')).toBeHidden();
    await playOnClock(page, 'd8', 'd5');
    await expect(moves(page)).toHaveText(['e4', 'd5', 'exd5', 'Qxd5']);
    await page.evaluate(() => window.graphics.restoreContext());
    await ready(page);
    await run(page, TO_THE_END);
    await expectSame(page);

    await playOnClock(page, 'b1', 'c3');
    await run(page, 2);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await run(page, 1);
    await expectSame(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    await playOnClock(page, 'd5', 'd2');
    await run(page, 2);
    await expectMoving(page);
    await page.getByRole('button', { name: 'New game' }).click();
    await page.getByRole('button', { name: 'Start game' }).click();
    await run(page, 1);
    await expect(square(page, 'd2')).toHaveAccessibleName('d2, white pawn');
    await expectSame(page);
  });
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('a capture is done at once', async ({ page }) => {
    await startOnClock(page, 'e2e4 d7d5');
    await playOnClock(page, 'e4', 'd5');
    await run(page, 1);
    await expectSame(page);
  });
});
