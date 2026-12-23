import assert from 'node:assert/strict';
import { test } from 'node:test';

import { squarePosition } from '../src/scene/board.js';
import { INTRO_TIME, dropAt, swingAt } from '../src/scene/intro.js';

const squares = [...'abcdefgh'].flatMap((file) => [...'12345678'].map((rank) => file + rank));

test('the intro starts with an empty board', () => {
  for (const square of squares) {
    assert.equal(dropAt(0, squarePosition(square)).visible, false, square);
  }
});

test('every piece stands still on its square, and the camera is in place, at the end', () => {
  for (const square of squares) {
    const end = dropAt(INTRO_TIME, squarePosition(square));
    assert.deepEqual(end, { visible: true, height: 0, stretch: 1 }, square);
  }
  assert.equal(Math.abs(swingAt(INTRO_TIME).turn), 0);
  assert.equal(swingAt(INTRO_TIME).distance, 1);
});

test('pieces only move down, and stay down once they land', () => {
  for (const square of ['a1', 'd5', 'h8']) {
    let last = Infinity;
    for (let time = 0; time <= INTRO_TIME; time += 0.01) {
      const { height, stretch } = dropAt(time, squarePosition(square));
      assert.ok(height <= last, `${square} at ${time}`);
      assert.ok(stretch > 0.7 && stretch < 1.3, `${square} at ${time}`);
      last = height;
    }
    assert.equal(last, 0);
  }
});
