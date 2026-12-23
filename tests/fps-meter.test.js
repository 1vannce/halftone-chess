import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createFpsMeter } from '../src/scene/fps-meter.js';

// Feeds the meter evenly spaced frames and returns the time of the last one.
function run(meter, { fps, seconds, from = 0 }) {
  const count = fps * seconds;
  for (let i = 0; i <= count; i += 1) meter.frame(from + (i * 1000) / fps);
  return from + seconds * 1000;
}

test('a steady 60 fps minute passes', () => {
  const meter = createFpsMeter({ warmup: 0 });
  run(meter, { fps: 60, seconds: 62 });

  const result = meter.result();
  assert.equal(result.done, true);
  assert.equal(result.passed, true);
  assert.equal(Math.round(result.average), 60);
});

test('a steady 30 fps passes, even when it measures just under 30', () => {
  for (const [fps, passed] of [[30, true], [29.97, true], [29, false]]) {
    const meter = createFpsMeter({ seconds: 5, warmup: 0 });
    run(meter, { fps, seconds: 7 });
    assert.equal(meter.result().done, true);
    assert.equal(meter.result().passed, passed, `${fps} fps`);
  }
});

test('one slow second fails the check', () => {
  const meter = createFpsMeter({ seconds: 5, warmup: 0 });
  let now = run(meter, { fps: 60, seconds: 2 });
  now = run(meter, { fps: 20, seconds: 1, from: now });
  run(meter, { fps: 60, seconds: 4, from: now });

  const result = meter.result();
  assert.equal(result.done, true);
  assert.equal(result.passed, false);
  assert.ok(result.lowest < 30);
});

test('a frozen page counts as slow, but a hidden page does not', () => {
  const frozen = createFpsMeter({ seconds: 3, warmup: 0 });
  run(frozen, { fps: 60, seconds: 1 });
  run(frozen, { fps: 60, seconds: 4, from: 6000 });
  assert.equal(frozen.result().passed, false);

  const hidden = createFpsMeter({ seconds: 3, warmup: 0 });
  run(hidden, { fps: 60, seconds: 1 });
  hidden.skipGap();
  run(hidden, { fps: 60, seconds: 4, from: 6000 });
  assert.equal(hidden.result().passed, true);
});

test('slow frames while the page warms up are ignored, and restart clears the result', () => {
  const meter = createFpsMeter({ seconds: 2, warmup: 2 });
  const now = run(meter, { fps: 10, seconds: 2 });
  run(meter, { fps: 60, seconds: 4, from: now });
  assert.equal(meter.result().passed, true);

  meter.restart();
  assert.equal(meter.result().done, false);
  assert.equal(meter.result().secondsLeft, 2);
});
