// Nobody can listen in a test, so these measure the sounds instead.

import { PAGE, expect, moves, openSaved, square, startTwoPlayers, test } from './page.js';

// Drawing without a graphics card is slow
test.describe.configure({ timeout: 60_000 });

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

// Opens the page and counts the audio contexts it makes and the parts of sounds it starts
async function openAndCount(page) {
  await page.addInitScript(() => {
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
  await openSaved(page, 'e2e4');
}

const isReady = (page) => expect.poll(() => page.evaluate(() => window.context?.state)).toBe('running');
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
  await expect.poll(() => count(page)).toEqual([1, 2]);
});

test('the mute button works and is remembered', async ({ page }) => {
  await openAndCount(page);
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await page.reload();
  await expect(page.locator('#sound .waves')).toBeHidden();

  await page.getByRole('button', { name: 'Switch to day' }).click();
  await move(page, 'd7', 'd5');
  await expect(moves(page)).toHaveCount(2);
  expect(await count(page)).toEqual([0, 0]);

  await page.getByRole('button', { name: 'Turn sound on' }).click();
  await expect(page.locator('#sound .cross')).toBeHidden();
  await isReady(page);
  expect(await count(page)).toEqual([1, 0]);
  await move(page, 'e4', 'd5');
  await expect(moves(page)).toHaveCount(3);
  await expect.poll(() => count(page)).toEqual([1, 2]);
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
