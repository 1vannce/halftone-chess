import assert from 'node:assert/strict';
import { test } from 'node:test';

import { evaluate } from '../../src/ai/evaluate.js';
import { Chess, DEFAULT_POSITION } from '../../vendor/chess.js/chess.js';

const score = (fen) => evaluate(new Chess(fen));

// Turns the board around and swaps the colors
function mirror(fen) {
  const [board, turn] = fen.split(' ');
  const swapCase = (letter) =>
    letter === letter.toUpperCase() ? letter.toLowerCase() : letter.toUpperCase();
  const flipped = board.split('/').reverse().join('/').replace(/[a-z]/gi, swapCase);
  return `${flipped} ${turn === 'w' ? 'b' : 'w'} - - 0 1`;
}

test('the starting position is even', () => {
  assert.equal(score(DEFAULT_POSITION), 0);
});

test('both colors are scored the same way', () => {
  const positions = [
    'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w - - 0 1',
    '8/5k2/3p4/3P1K2/8/6P1/8/8 w - - 0 1',
    '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
  ];
  for (const fen of positions) assert.equal(score(fen), score(mirror(fen)), fen);
});

test('a missing piece costs about its value, whoever is to move', () => {
  const noBlackQueen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

  assert.ok(score(`${noBlackQueen} w - - 0 1`) > 850);
  assert.ok(score(`${noBlackQueen} b - - 0 1`) < -850);
});

test('a position nobody can win is even', () => {
  assert.equal(score('8/8/8/4k3/8/8/8/N3K3 w - - 0 1'), 0);
});
