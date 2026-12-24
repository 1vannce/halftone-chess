// Nobody can listen in a test, so these measure the sounds instead.

import { PAGE, expect, moves, playOnClock, ready, square, startOnClock, startTwoPlayers, test } from './page.js';

test.describe.configure({ timeout: 60_000 });

// These tests look at the pieces and the page, never at the picture
test.use({ drawing: false });

test('every sound can be heard, is not too loud, and fades out', async ({ page }) => {
  await page.goto(PAGE);
  const sounds = await page.evaluate(async () => {
    const { SOUND_NAMES, playSound } = await import('/src/audio/sounds.js');
    const rate = 44100;
    const render = async (names) => {
      const context = new OfflineAudioContext(1, rate * 2, rate);
      for (const name of names) playSound(context, context.destination, name);
      const samples = (await context.startRendering()).getChannelData(0);
      const loudest = (from) => samples.slice(from).reduce((a, b) => Math.max(a, Math.abs(b)), 0);
      return { names: names.join(' + '), peak: loudest(0), rest: loudest(rate * 1.5) };
    };
    // Alone, and as they are heard after a capture
    return Promise.all(SOUND_NAMES.flatMap((name) => [render([name]), render(['capture', name])]));
  });

  expect(sounds).toHaveLength(10);
  for (const { names, peak, rest } of sounds) {
    expect(peak, names).toBeGreaterThan(0.1);
    expect(peak, names).toBeLessThan(1);
    expect(rest, names).toBe(0);
  }
});

// Counts the audio contexts that the page makes and the parts of sounds that it starts
const countSounds = (page) =>
  page.addInitScript(() => {
    window.contexts = 0;
    window.started = 0;
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        window.context = this;
        window.contexts += 1;
      }
    };
    for (const node of [OscillatorNode, AudioBufferSourceNode]) {
      const { start } = node.prototype;
      node.prototype.start = function (...when) {
        window.started += 1;
        return start.apply(this, when);
      };
    }
  });

async function openAndCount(page) {
  await countSounds(page);
  await startOnClock(page, 'e2e4');
}

const isReady = (page) => expect.poll(() => page.evaluate(() => window.context?.state)).toBe('running');

// Goes on by frames of a tenth of a second
async function run(page, time) {
  for (let i = 0; i < time; i += 100) await page.clock.fastForward(100);
}

const count = (page) => page.evaluate(() => [window.contexts, window.started]);

async function move(page, from, to) {
  // The flat cells are out of sight behind the 3D board, but still take clicks
  await square(page, from).dispatchEvent('click');
  await square(page, to).dispatchEvent('click');
}

test('no sound before a tap, then moves can be heard', async ({ page }) => {
  await openAndCount(page);
  await expect(moves(page)).toHaveCount(1);
  expect(await count(page)).toEqual([0, 0]);

  await page.getByRole('button', { name: 'Switch to day' }).click();
  await isReady(page);
  expect(await count(page)).toEqual([1, 0]);
  await move(page, 'd7', 'd5');
  await expect(moves(page)).toHaveCount(2);
  await run(page, 600);
  expect(await count(page)).toEqual([1, 2]);
});

test('on the 3D board the sounds wait for the landing and for the big word', async ({ page }) => {
  const started = async () => (await count(page))[1];
  await countSounds(page);
  await startOnClock(page, 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6');
  await page.getByRole('button', { name: 'Switch to day' }).click();
  await isReady(page);
  const mate = () => playOnClock(page, 'h5', 'f7');

  await mate();
  await run(page, 300);
  expect(await started()).toBe(0);
  await run(page, 200);
  expect(await started()).toBe(2); // the capture
  await run(page, 1500);
  await expect(page.locator('#ending')).toHaveCount(0);
  expect(await started()).toBe(2);
  await run(page, 1000);
  await expect(page.locator('#ending')).toBeVisible();
  expect(await started()).toBe(6); // the checkmate

  // An undo also takes back the sounds that did not play yet
  const undo = page.getByRole('button', { name: 'Undo' });
  await undo.click();
  await mate();
  await run(page, 200);
  await undo.click();
  await run(page, 3000);
  expect(await started()).toBe(6);
  await mate();
  await run(page, 1200);
  await undo.click();
  await run(page, 3000);
  expect(await started()).toBe(8);

  // A second move in the air makes the first one sound at once, so none gets lost
  await playOnClock(page, 'd2', 'd3');
  await run(page, 200);
  await playOnClock(page, 'd7', 'd6');
  expect(await started()).toBe(10);
  await run(page, 600);
  expect(await started()).toBe(12);
});

test.describe('with real drawing', () => {
  test.use({ drawing: true });

  test('without 3D there is no landing to wait for', async ({ page }) => {
    const started = async () => (await count(page))[1];
    await openAndCount(page);
    await page.getByRole('button', { name: 'Switch to day' }).click();
    await isReady(page);
    await playOnClock(page, 'd7', 'd6');
    expect(await started()).toBe(0);
    await run(page, 600);
    expect(await started()).toBe(2);

    await page.evaluate(() => {
      const context = document.querySelector('#scene').getContext('webgl2');
      context.getExtension('WEBGL_lose_context').loseContext();
    });
    await expect(page.locator('#scene')).toBeHidden();
    await playOnClock(page, 'd2', 'd4');
    expect(await started()).toBe(4);
    await run(page, 1000);
    expect(await started()).toBe(4);
  });
});

test('the mute button works and is remembered', async ({ page }) => {
  await openAndCount(page);
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await page.reload();
  await ready(page);
  await expect(page.locator('#sound .waves')).toBeHidden();

  await page.getByRole('button', { name: 'Switch to day' }).click();
  await move(page, 'd7', 'd5');
  await expect(moves(page)).toHaveCount(2);
  await run(page, 600);
  expect(await count(page)).toEqual([0, 0]);

  await page.getByRole('button', { name: 'Turn sound on' }).click();
  await expect(page.locator('#sound .cross')).toBeHidden();
  await isReady(page);
  expect(await count(page)).toEqual([1, 0]);
  await move(page, 'e4', 'd5');
  await expect(moves(page)).toHaveCount(3);
  await run(page, 600);
  expect(await count(page)).toEqual([1, 2]);
});

test('the game works without audio and without storage', async ({ page }) => {
  await page.addInitScript(() => {
    delete window.AudioContext;
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Blocked');
      },
    });
  });
  await page.goto(PAGE);
  await startTwoPlayers(page);
  await move(page, 'e2', 'e4');
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await page.getByRole('button', { name: 'Turn sound on' }).click();
  await move(page, 'e7', 'e5');
  await expect(moves(page)).toHaveText(['e4', 'e5']);
});

test('the bar fits on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(PAGE);
  for (const font of ['system-ui', 'monospace']) {
    await page.evaluate((name) => (document.body.style.fontFamily = name), font);
    const { x, width } = await page.getByRole('navigation').boundingBox();
    expect(x, font).toBeGreaterThanOrEqual(0);
    expect(x + width, font).toBeLessThanOrEqual(320);
  }
});
