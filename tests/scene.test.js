import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PIECE_NAMES } from '../src/board2d/pieces.js';
import { squareAt, squarePosition } from '../src/scene/board.js';
import { createCamera } from '../src/scene/camera.js';
import { grassShape, rockShape, waterShape } from '../src/scene/island.js';
import { pieceKinds, pieceShape } from '../src/scene/pieces.js';
import { themes } from '../src/scene/themes.js';
import { Color } from '../vendor/three/three.module.js';

const colorsOf = (theme) => Object.entries(theme).filter(([, value]) => typeof value === 'string');

// WCAG contrast, from 1 (the same) to 21 (black on white)
function contrast(first, second) {
  const [dark, light] = [first, second]
    .map((color) => new Color(color).g)
    .sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

test('both themes set the same values, all in grays', () => {
  assert.deepEqual(Object.keys(themes.night), Object.keys(themes.day));
  for (const theme of Object.values(themes)) {
    for (const [name, value] of colorsOf(theme)) {
      const channels = [1, 3, 5].map((start) => parseInt(value.slice(start, start + 2), 16));
      const spread = Math.max(...channels) - Math.min(...channels);
      assert.ok(spread <= 8, `${name} ${value} is not gray`);
    }
  }
});

test('the two sides are far apart in both themes', () => {
  for (const theme of Object.values(themes)) {
    assert.ok(contrast(theme.whitePiece, theme.blackPiece) > 7);
    assert.ok(contrast(theme.whitePiece, theme.whiteEyes) > 7);
    assert.ok(contrast(theme.blackPiece, theme.blackEyes) > 7);
  }
});

test('squares sit where a player expects them', () => {
  assert.deepEqual(squarePosition('a1'), { x: -3.5, z: 3.5 });
  assert.deepEqual(squarePosition('h8'), { x: 3.5, z: -3.5 });
});

test('a point on the board belongs to one square', () => {
  for (const square of ['a1', 'e4', 'h8']) assert.equal(squareAt(squarePosition(square)), square);
  assert.equal(squareAt({ x: 0.1, z: 0.9 }), 'e4');
  assert.equal(squareAt({ x: 4.1, z: 0 }), null);
  assert.equal(squareAt({ x: 0, z: -4.1 }), null);
});

test('the camera stays where it was dragged until the player changes sides', () => {
  const element = Object.assign(new EventTarget(), { setPointerCapture() {} });
  const point = (type, clientX) =>
    element.dispatchEvent(
      Object.assign(new Event(type), { pointerId: 1, button: 0, clientX, clientY: 0 }),
    );
  const orbit = createCamera(element);
  point('pointerdown', 0);
  point('pointermove', 100);
  point('pointerup', 100);
  const { turn } = orbit.update(Infinity);
  assert.notEqual(turn, 0);

  orbit.sitAt(false);
  assert.equal(orbit.update(Infinity).turn, turn);
  orbit.sitAt(true);
  assert.equal(Math.abs(orbit.update(Infinity).turn), Math.PI);
});

test('there is a shape for every kind of piece', () => {
  assert.deepEqual([...pieceKinds].sort(), Object.values(PIECE_NAMES).sort());
});

test('every piece fits inside one square and stands on the board', () => {
  for (const kind of pieceKinds) {
    const { body } = pieceShape(kind);
    body.computeBoundingBox();
    const { min, max } = body.boundingBox;
    assert.ok(Math.max(max.x, -min.x, max.z, -min.z) < 0.5, `${kind} is too wide`);
    assert.ok(Math.abs(min.y) < 0.01, `${kind} does not touch the board`);
  }
});

test('island shapes have valid points', () => {
  for (const shape of [grassShape(), rockShape(), waterShape()]) {
    assert.ok(shape.attributes.position.array.every(Number.isFinite));
  }
});

test('the grass faces up, not inside out', () => {
  const { position, normal } = grassShape().attributes;
  for (let i = 0; i < position.count; i += 1) {
    if (Math.hypot(position.getX(i), position.getZ(i)) < 5) assert.ok(normal.getY(i) > 0.9);
  }
});
