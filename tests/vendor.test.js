import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Chess } from '../vendor/chess.js/chess.js';
import { REVISION, Vector3 } from '../vendor/three/three.module.js';

test('Three.js loads at the pinned version', () => {
  assert.equal(REVISION, '187');
  assert.equal(new Vector3(3, 4, 0).length(), 5);
});

test('chess.js plays a game to checkmate', () => {
  const game = new Chess();
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) game.move(move);

  assert.equal(game.isCheckmate(), true);
  assert.equal(game.turn(), 'w');
});

test('chess.js rejects an illegal move', () => {
  const game = new Chess();

  assert.throws(() => game.move('e5'));
  assert.equal(game.history().length, 0);
});
