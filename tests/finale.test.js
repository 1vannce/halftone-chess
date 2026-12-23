import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Vector3 } from '../vendor/three/three.module.js';
import { BURST_AT, FINALE_TIME, createFinale, leanKing, toppleAt } from '../src/scene/finale.js';
import { createPieces } from '../src/scene/pieces.js';

const FRAME = 1 / 60;
const HOME = { x: 0.5, z: -3.5 };

function setUp(kind) {
  const king = createPieces().add('black', 'king', HOME);
  const log = [];
  const sweep = { value: new Vector3() };
  let rays = 1;
  const finale = createFinale({
    burst: { start: (color) => log.push(`burst ${color}`) },
    sweep,
    growCheck: (size) => {
      rays = size;
    },
    onWord: () => log.push('word'),
  });
  finale.begin(kind, king, 'b');
  const run = (seconds) => {
    for (let time = 0; time < seconds; time += FRAME) finale.update(FRAME, true);
  };
  return { king, log, sweep, finale, run, rays: () => rays };
}

test('nothing begins before the last move is still', () => {
  for (const kind of ['check', 'checkmate', 'draw']) {
    const { king, log, finale } = setUp(kind);
    for (const seconds of [FRAME, Infinity]) finale.update(seconds, false);
    assert.equal(king.rotation.z, 0);
    assert.deepEqual(log, []);
  }
});

test('the king topples, bursts, and then the word comes', () => {
  const { king, log, sweep, finale, run } = setUp('checkmate');
  run(BURST_AT - 0.05);
  assert.equal(king.rotation.z, -Math.PI / 2);
  assert.equal(king.visible, true);
  assert.equal(sweep.value.z, 0);
  finale.update(0.1, true);
  assert.equal(king.visible, false);
  assert.deepEqual(log, ['burst b']);
  // The burst of the king itself does not hold the finale up
  finale.update(FRAME, false);
  assert.ok(sweep.value.z > 0);
  run(FINALE_TIME);
  assert.deepEqual(log, ['burst b', 'word']);
  assert.equal(sweep.value.z, 0);
});

test('with reduced motion, or when it is switched on halfway, the king only lies down', () => {
  for (const wait of [0, 0.5]) {
    const { king, log, sweep, finale, run } = setUp('checkmate');
    run(wait);
    finale.update(Infinity, true);
    assert.equal(king.visible, true);
    assert.equal(king.rotation.z, -Math.PI / 2);
    assert.equal(sweep.value.z, 0);
    finale.update(Infinity, true);
    assert.deepEqual(log, ['word']);
  }
});

test('a stop halfway ends the ring of dots and shows no word', () => {
  const { log, sweep, finale, run } = setUp('checkmate');
  run(BURST_AT + 0.1);
  assert.ok(sweep.value.z > 0);
  finale.stop();
  run(FINALE_TIME);
  assert.equal(sweep.value.z, 0);
  assert.deepEqual(log, ['burst b']);
});

test('a king in check shivers and stands straight again', () => {
  const { king, log, run, rays } = setUp('check');
  run(0.05);
  assert.notEqual(king.rotation.z, 0);
  assert.ok(rays() > 1);
  run(1);
  assert.ok(Math.abs(king.rotation.z) < 1e-9);
  assert.ok(Math.abs(king.position.x - HOME.x) < 1e-9);
  assert.equal(rays(), 1);
  assert.deepEqual(log, []);
});

test('a check with reduced motion, or when it is switched on halfway, leaves the king still', () => {
  for (const wait of [0, 0.2]) {
    const { king, finale, run, rays } = setUp('check');
    run(wait);
    finale.update(Infinity, true);
    assert.deepEqual(king.position.toArray(), [HOME.x, 0, HOME.z]);
    assert.ok(Math.abs(king.rotation.z) < 1e-9);
    assert.equal(rays(), 1);
  }
});

test('a falling king stays above the board and ends on its own tile', () => {
  const { king } = setUp('checkmate');
  const point = new Vector3();
  const { position } = king.children[0].geometry.attributes;
  // For a player on either side
  for (const facing of [0, Math.PI]) {
    king.rotation.y = facing;
    for (let time = 0; time < BURST_AT; time += 0.05) {
      leanKing(king, toppleAt(time), HOME);
      king.updateMatrixWorld(true);
      let [low, left, right] = [Infinity, Infinity, -Infinity];
      for (let i = 0; i < position.count; i += 1) {
        point.fromBufferAttribute(position, i).applyMatrix4(king.matrixWorld);
        low = Math.min(low, point.y);
        left = Math.min(left, point.x);
        right = Math.max(right, point.x);
      }
      assert.ok(low > -0.03, `${low} at ${time}`);
      if (toppleAt(time) === Math.PI / 2) {
        assert.ok(Math.abs((left + right) / 2 - HOME.x) < 0.03);
      }
    }
  }
});
