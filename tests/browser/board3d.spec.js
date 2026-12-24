// Plays the game on the 3D board. A graphics card is not needed.

import {
  PAGE,
  expect,
  moves,
  openSaved,
  square,
  startOnClock,
  startTwoPlayers,
  test,
  title,
} from './page.js';

// Without motion the camera is where it should be at once
// Drawing without a graphics card is slow
test.describe.configure({ timeout: 60_000 });

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ready = (page) => expect(page.locator('#scene')).toBeVisible({ timeout: 30_000 });

// Where to tap for a square, from the player's side or from the top. On a piece
// that is its head, because the piece in front may hide the rest.
async function placeOf(page, name, { flipped = false, view = 'reset' } = {}) {
  return page.evaluate(
    async (options) => {
      const { createCamera } = await import('/src/scene/camera.js');
      const { squarePosition } = await import('/src/scene/board.js');
      const { Vector3 } = await import('/vendor/three/three.module.js');
      const orbit = createCamera(document.createElement('canvas'));
      const { width, height } = document.querySelector('#scene').getBoundingClientRect();
      orbit.resize({ width, height }, document.querySelector('#board').getBoundingClientRect());
      orbit.sitAt(options.flipped);
      orbit.show(options.view);
      orbit.update(Infinity);
      orbit.camera.updateProjectionMatrix();
      const { x, z } = squarePosition(options.name);
      const isEmpty = !document.querySelector(`[data-square="${options.name}"] .piece`);
      const place = new Vector3(x, isEmpty ? 0 : 0.55, z).project(orbit.camera);
      return { x: ((place.x + 1) / 2) * width, y: ((1 - place.y) / 2) * height };
    },
    { name, flipped, view },
  );
}

async function tap(page, name, options) {
  const { x, y } = await placeOf(page, name, options);
  await page.mouse.click(x, y);
}

test('plays moves with taps, survives a reload and goes on', async ({ page }) => {
  await page.goto(PAGE);
  await ready(page);
  await startTwoPlayers(page);

  await tap(page, 'e2');
  await expect(square(page, 'e2')).toHaveAttribute('aria-selected', 'true');
  await tap(page, 'e4');
  await expect(moves(page)).toHaveText(['e4']);

  // The camera now sits at Black's side
  await tap(page, 'd7', { flipped: true });
  await tap(page, 'd5', { flipped: true });
  await expect(moves(page)).toHaveText(['e4', 'd5']);

  await page.reload();
  await ready(page);
  await expect(title(page)).toHaveText('White to move');
  // The king on e1 stands in front of e2, but the dot of the move shows through
  await tap(page, 'f1');
  await tap(page, 'e2');
  await expect(moves(page)).toHaveText(['e4', 'd5', 'Be2']);
});

test('dragging turns the camera and never moves a piece', async ({ page }) => {
  await openSaved(page, 'e2e4 e7e5');
  await ready(page);
  const from = await placeOf(page, 'd2');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y - 60, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('[aria-selected="true"]')).toHaveCount(0);

  await page.getByRole('button', { name: 'Reset' }).click();
  await tap(page, 'd2');
  await expect(square(page, 'd2')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Top' }).click();
  await tap(page, 'd4', { view: 'top' });
  await expect(moves(page)).toHaveText(['e4', 'e5', 'd4']);
});

test('en passant can be tapped behind the pawn it captures', async ({ page }) => {
  await openSaved(page, 'e2e4 a7a6 e4e5 d7d5');
  await ready(page);
  await tap(page, 'e5');
  await tap(page, 'd6');
  await expect(moves(page)).toHaveText(['e4', 'a6', 'e5', 'd5', 'exd6']);
});

test('the flat board fills in while 3D loads slowly', async ({ page }) => {
  let load;
  const wait = new Promise((resolve) => {
    load = resolve;
  });
  await page.route('**/board3d.js', async (route) => {
    await wait;
    await route.fallback();
  });
  await openSaved(page, 'e2e4 e7e5');
  await square(page, 'd2').click();
  await square(page, 'd4').click();
  await expect(moves(page)).toHaveText(['e4', 'e5', 'd4']);

  // A selected piece stays selected when 3D takes over
  await square(page, 'e5').click();
  load();
  await ready(page);
  await tap(page, 'd4', { flipped: true });
  await expect(moves(page)).toHaveText(['e4', 'e5', 'd4', 'exd4']);
});

test('the sun and moon button changes the scene, and the choice is kept', async ({ page }) => {
  await openSaved(page, 'e2e4 e7e5');
  await ready(page);
  await expect(page.locator('body')).toHaveAttribute('data-theme', 'night');
  // How bright the sky is, between the panels at the left edge
  const brightness = async () => {
    const picture = await page.screenshot({ clip: { x: 2, y: 200, width: 8, height: 8 } });
    return page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(data)).blob());
      const pen = new OffscreenCanvas(8, 8).getContext('2d');
      pen.drawImage(image, 0, 0);
      return pen.getImageData(4, 4, 1, 1).data[0];
    }, `data:image/png;base64,${picture.toString('base64')}`);
  };
  expect(await brightness()).toBeLessThan(60);

  await page.getByRole('button', { name: 'Switch to day' }).click();
  await expect.poll(brightness, { timeout: 30_000 }).toBeGreaterThan(200);
  await page.reload();
  await ready(page);
  await expect(page.getByRole('button', { name: 'Switch to night' })).toBeVisible();
  await expect.poll(brightness, { timeout: 30_000 }).toBeGreaterThan(200);
});

test('the keyboard still plays', async ({ page }) => {
  await openSaved(page, 'e2e4 e7e5');
  await ready(page);
  await square(page, 'e2').focus();
  for (const key of ['ArrowLeft', 'Enter', 'ArrowUp', 'ArrowUp', 'Enter']) {
    await page.keyboard.press(key);
  }
  await expect(moves(page)).toHaveText(['e4', 'e5', 'd4']);
});

test('the flat board takes over when the browser takes 3D away', async ({ page }) => {
  await openSaved(page, 'e2e4 e7e5');
  await ready(page);
  const picture = await page.locator('#scene').screenshot();
  await page.evaluate(() => {
    const context = document.querySelector('#scene').getContext('webgl2');
    window.graphics = context.getExtension('WEBGL_lose_context');
    window.graphics.loseContext();
  });
  await expect(page.locator('#scene')).toBeHidden();
  await page.evaluate(() => window.graphics.restoreContext());
  await ready(page);
  // Shadows and reflections are back too
  await expect
    .poll(async () => picture.equals(await page.locator('#scene').screenshot()), { timeout: 30_000 })
    .toBe(true);

  await page.evaluate(() => window.graphics.loseContext());
  await expect(page.locator('#scene')).toBeHidden();
  await square(page, 'd2').click();
  await square(page, 'd4').click();
  await expect(moves(page)).toHaveText(['e4', 'e5', 'd4']);

  await page.evaluate(() => window.graphics.restoreContext());
  await ready(page);
  await tap(page, 'e5', { flipped: true });
  await tap(page, 'd4', { flipped: true });
  await expect(moves(page)).toHaveText(['e4', 'e5', 'd4', 'exd4']);
});

test('the flat board does the work when the browser has no 3D', async ({ page }) => {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type.startsWith('webgl') ? null : getContext.call(this, type, ...rest);
    };
  });
  await openSaved(page, 'e2e4 e7e5');
  await expect(page.locator('body')).toHaveAttribute('data-board', 'flat');
  await square(page, 'd2').click();
  await square(page, 'd4').click();
  await expect(moves(page)).toHaveText(['e4', 'e5', 'd4']);
  await expect(page.locator('#scene')).toHaveCount(0);
});

test.describe('on a sharp screen', () => {
  test.use({ deviceScaleFactor: 2 });

  test('the picture gets simpler when drawing is slow, and the game goes on', async ({ page }) => {
    await startOnClock(page, 'e2e4 e7e5');
    const run = async (frames, time) => {
      for (let i = 0; i < frames; i += 1) await page.clock.fastForward(time);
      return page.evaluate(async () => {
        const { halftone } = await import('/src/scene/halftone.js');
        return [document.querySelector('#scene').width, halftone.dots.value];
      });
    };
    // The first checks do not count
    expect(await run(100, 20)).toEqual([780, true]);
    expect(await run(12, 100)).toEqual([585, true]);
    expect(await run(15, 100)).toEqual([390, true]);
    expect(await run(15, 100)).toEqual([390, false]);
    await tap(page, 'd2');
    await tap(page, 'd4');
    await expect(moves(page)).toHaveText(['e4', 'e5', 'd4']);
  });
});

test('the pill bar does not cover the camera buttons on a phone on its side', async ({ page }) => {
  await page.goto(PAGE);
  await ready(page);
  const boxOf = (selector) => page.locator(selector).boundingBox();
  // Fonts differ from computer to computer
  for (const font of ['system-ui', 'monospace']) {
    await page.evaluate((name) => (document.body.style.fontFamily = name), font);
    for (const width of [640, 735, 799, 800, 860]) {
      await page.setViewportSize({ width, height: 360 });
      const [name, bar, camera] = await Promise.all(['h1', 'nav', '#camera'].map(boxOf));
      expect(name.x + name.width, `name at ${width}, ${font}`).toBeLessThanOrEqual(bar.x);
      expect(bar.x + bar.width, `bar at ${width}, ${font}`).toBeLessThanOrEqual(camera.x);
    }
  }
});
