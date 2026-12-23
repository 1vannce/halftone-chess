import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PIECE_NAMES } from '../src/board2d/pieces.js';
import { squarePosition } from '../src/scene/board.js';
import { pieceKinds, pieceShape } from '../src/scene/piece-shapes.js';
import { createPieces, eyesOpen, glance } from '../src/scene/pieces.js';

const FRAME = 1 / 60;

// Pieces on a1, d4 and h1 that look at White
function setUp() {
  const pieces = createPieces();
  const [a1, d4, h1] = ['a1', 'd4', 'h1'].map((square) =>
    pieces.add('white', 'pawn', squarePosition(square)),
  );
  let time = 10;
  const run = (seconds) => {
    for (const end = time + seconds; time < end; time += FRAME) pieces.update(time);
  };
  run(FRAME);
  return { pieces, a1, d4, h1, run };
}

const eyesOf = (piece) => piece.children[1];
const turnOf = (piece) => eyesOf(piece).rotation.y;

test('there is a shape for every kind of piece', () => {
  assert.deepEqual([...pieceKinds].sort(), Object.values(PIECE_NAMES).sort());
});

test('every piece fits inside one square and stands on the board', () => {
  for (const kind of pieceKinds) {
    const { body } = pieceShape(kind);
    assert.ok(body.attributes.position.array.every(Number.isFinite));
    body.computeBoundingBox();
    const { min, max } = body.boundingBox;
    assert.ok(Math.max(max.x, -min.x, max.z, -min.z) < 0.5, `${kind} is too wide`);
    assert.ok(Math.abs(min.y) < 0.01, `${kind} does not touch the board`);
  }
});

test('eyes blink now and then, each square at its own moment', () => {
  const blinksOf = (square) => {
    const times = [];
    for (let time = 0; time < 30; time += FRAME) {
      if (eyesOpen(time, squarePosition(square)) < 0.5) times.push(time);
    }
    return times;
  };
  const e4 = blinksOf('e4');
  assert.ok(e4.length > 0);
  assert.ok(e4.length * FRAME < 2, 'the eyes are closed for too long');
  assert.notDeepEqual(e4, blinksOf('d4'));
});

test('eyes slide to the side that something is on', () => {
  assert.equal(glance(0), 0);
  assert.ok(glance(0.4) > 0 && glance(-0.4) < 0);
  assert.equal(glance(Math.PI / 2), 1);
});

test('the others watch a piece that moved, then look at the player again', () => {
  const { pieces, a1, d4, h1, run } = setUp();
  pieces.watch(d4);
  run(0.6);
  assert.ok(turnOf(a1) > 0.5);
  assert.ok(turnOf(h1) < -0.5);
  assert.equal(turnOf(d4), 0);
  run(1.5);
  for (const piece of [a1, d4, h1]) assert.ok(Math.abs(turnOf(piece)) < 0.02);
});

test('the pieces stop watching when there is nothing to watch', () => {
  const { pieces, a1, d4, run } = setUp();
  pieces.watch(d4);
  run(0.3);
  pieces.watch(null);
  run(0.6);
  assert.ok(Math.abs(turnOf(a1)) < 0.02);
});

test('at time 0, for reduced motion, all eyes are open and look ahead', () => {
  const { pieces, a1, d4, h1, run } = setUp();
  pieces.watch(d4);
  run(0.3);
  pieces.update(0);
  pieces.watch(d4);
  pieces.update(0);
  for (const piece of [a1, d4, h1]) {
    assert.equal(Math.abs(turnOf(piece)), 0);
    assert.equal(eyesOf(piece).scale.y, 1);
  }
});

test('a piece keeps its blinking rhythm while it hops', () => {
  const { pieces, d4, run } = setUp();
  run(FRAME);
  const time = 60;
  pieces.update(time);
  const open = eyesOf(d4).scale.y;
  for (let i = 1; i < 10; i += 1) {
    d4.position.set(i / 10, 1, i / 5);
    pieces.update(time);
    assert.equal(eyesOf(d4).scale.y, open);
  }
});
