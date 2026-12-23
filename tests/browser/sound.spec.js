// Nobody can listen in a test, so these measure the sounds instead.

import { PAGE, expect, test } from './page.js';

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
