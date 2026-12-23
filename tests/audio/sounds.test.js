import assert from 'node:assert/strict';
import { test } from 'node:test';

import { moveSounds } from '../../src/audio/sounds.js';
import { Game } from '../../src/game/game.js';

// The sounds of the last of these moves
function soundsAfter(moves, startFen) {
  const game = new Game({ mode: 'two-player', ...(startFen && { startFen }) });
  let last;
  for (const text of moves.split(' ')) {
    last = game.move({ from: text.slice(0, 2), to: text.slice(2, 4), promotion: text[4] });
    assert.ok(last, `${text} should be legal`);
  }
  return moveSounds(game, last);
}

test('a move taps and a capture pops', () => {
  assert.deepEqual(soundsAfter('e2e4'), ['move']);
  assert.deepEqual(soundsAfter('e2e4 d7d5 e4d5'), ['capture']);
  assert.deepEqual(soundsAfter('e2e4 a7a6 e4e5 d7d5 e5d6'), ['capture'], 'en passant');
});

test('check adds its own sound', () => {
  assert.deepEqual(soundsAfter('e2e4 f7f6 d1h5'), ['move', 'check']);
  assert.deepEqual(soundsAfter('e2e4 e7e5 d1h5 a7a6 h5f7'), ['capture', 'check']);
});

test('the end of a game sounds different for checkmate and a draw', () => {
  assert.deepEqual(soundsAfter('f2f3 e7e5 g2g4 d8h4'), ['move', 'checkmate']);
  assert.deepEqual(soundsAfter('g1g6', '7k/8/8/8/8/8/8/K5Q1 w - - 0 1'), ['move', 'draw'], 'stalemate');
  assert.deepEqual(soundsAfter('a1b2', '7k/8/8/8/8/8/1p6/K7 w - - 0 1'), ['capture', 'draw']);
});
