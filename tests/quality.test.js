import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LEVELS, createQuality } from '../src/scene/quality.js';

// Feeds evenly spaced frames, and gives the level that came out
function player() {
  const quality = createQuality();
  let now = 0;
  const run = (fps, seconds) => {
    const count = Math.round(fps * seconds);
    for (let i = 0; i < count; i += 1) {
      now += 1000 / fps;
      quality.frame(now);
    }
    return LEVELS.indexOf(quality.settings());
  };
  return { quality, run };
}

test('resolution and shadows go down before the dots', () => {
  const [best, ...lower] = LEVELS;
  assert.equal(best.dots, true);
  lower.forEach((level, i) => {
    assert.ok(level.maxPixelRatio <= LEVELS[i].maxPixelRatio);
    assert.ok(level.shadowSize <= LEVELS[i].shadowSize);
  });
  const withoutDots = LEVELS.findIndex(({ dots }) => !dots);
  assert.equal(withoutDots, LEVELS.length - 1);
  assert.equal(LEVELS[withoutDots - 1].maxPixelRatio, LEVELS[withoutDots].maxPixelRatio);
  assert.equal(LEVELS[withoutDots - 1].shadowSize, LEVELS[withoutDots].shadowSize);
});

test('nothing changes at 30 frames per second or more', () => {
  for (const fps of [120, 60, 40, 30, 29.97]) assert.equal(player().run(fps, 60), 0, `${fps} fps`);
});

test('a slow device goes down step by step, and stops at the last step', () => {
  const { run } = player();
  assert.equal(run(20, 2), 1);
  assert.equal(run(20, 2), 2);
  assert.equal(run(20, 60), LEVELS.length - 1);
});

test('it stays at the first step that is fast enough', () => {
  const { run } = player();
  assert.equal(run(24, 2), 1);
  assert.equal(run(45, 60), 1);
});

test('slow moves on a still board that is fast also count', () => {
  const { run } = player();
  run(40, 5);
  run(25, 0.85);
  run(40, 3);
  run(25, 0.85);
  assert.equal(run(40, 3), 1);
});

test('a single hiccup, slow starts and breaks do not count', () => {
  const { quality, run } = player();
  assert.equal(run(2, 0.5), 0); // the first frame, while everything is made ready
  run(60, 20);
  assert.equal(run(2, 0.5), 0);
  run(60, 20);
  assert.equal(run(2, 0.5), 0);
  run(60, 20);
  // The page is hidden for a while, twice in a row
  for (let i = 0; i < 2; i += 1) {
    quality.settle();
    run(0.1, 10);
    assert.equal(run(60, 2), 0);
  }
});
