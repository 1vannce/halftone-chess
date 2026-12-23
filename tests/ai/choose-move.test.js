import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { chooseMove, LEVELS } from '../../src/ai/choose-move.js';
import { DEFAULT_POSITION } from '../../vendor/chess.js/chess.js';
import { saveOf, seededRandom } from './helpers.js';

const text = ({ from, to, promotion = '' }) => from + to + promotion;

function choose(level, fen, { moves, seed = 1, maxPositions = 5000 } = {}) {
  return text(chooseMove(saveOf(level, fen, moves), { maxPositions, random: seededRandom(seed) }));
}

const chooseMany = (level, fen, times) =>
  Array.from({ length: times }, (_, seed) => choose(level, fen, { seed }));

describe('good moves', () => {
  test('Medium and Hard play checkmate in one', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';

    for (const level of ['medium', 'hard']) {
      assert.deepEqual(new Set(chooseMany(level, fen, 10)), new Set(['a1a8']));
    }
  });

  test('Hard finds a checkmate in two', () => {
    // 1. Rb7 leaves Black only king moves, then 2. Ra8 is checkmate
    const fen = '6k1/8/8/8/8/8/1R6/R5K1 w - - 0 1';
    const first = choose('hard', fen);

    assert.ok(['a1a7', 'b2b7'].includes(first), `played ${first}`);
  });

  test('Black plays checkmate in one too', () => {
    assert.equal(choose('hard', 'r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1'), 'a8a1');
  });

  test('Hard promotes to a queen before the pawn is lost', () => {
    assert.equal(choose('hard', '8/P1k5/8/8/8/8/8/K7 w - - 0 1'), 'a7a8q');
  });

  test('Hard promotes to a knight when that is checkmate', () => {
    assert.equal(choose('hard', '6br/5Ppk/6pp/8/8/8/8/K7 w - - 0 1'), 'f7f8n');
  });

  test('Medium does not give its queen for a protected pawn', () => {
    const fen = '4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1';

    assert.ok(!chooseMany('medium', fen, 10).includes('d2d6'));
  });
});

describe('draws', () => {
  test('Hard does not stalemate when it is winning', () => {
    assert.notEqual(choose('hard', '7k/8/8/6Q1/8/8/8/K7 w - - 0 1'), 'g5g6');
  });

  test('Hard avoids repeating a position when winning, and repeats it when losing', () => {
    // The kings step away and White steps back. Black can now repeat the start.
    const moves = ['a1b1', 'h8g8', 'b1a1'];
    const blackIsLosing = '7k/8/8/8/8/8/3QR3/K7 w - - 0 1';
    const blackIsWinning = '7k/8/8/8/3r4/4q3/8/K7 w - - 0 1';

    assert.equal(choose('hard', blackIsLosing, { moves }), 'g8h8');
    assert.notEqual(choose('hard', blackIsWinning, { moves }), 'g8h8');
  });
});

describe('levels', () => {
  test('Easy plays a weaker move about 1 time in 4', () => {
    // Taking the queen is clearly best
    const fen = '4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1';
    const weaker = chooseMany('easy', fen, 400).filter((move) => move !== 'e4d5').length;

    assert.ok(weaker > 70 && weaker < 130, `${weaker} of 400 were weaker`);
  });

  test('Medium and Hard always take a free queen', () => {
    const fen = '4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1';

    for (const level of ['medium', 'hard']) {
      assert.deepEqual(new Set(chooseMany(level, fen, 10)), new Set(['e4d5']));
    }
  });

  test('Medium does not always open the same way', () => {
    assert.ok(new Set(chooseMany('medium', DEFAULT_POSITION, 20)).size > 1);
  });

  test('every level answers within its time limit', () => {
    const fen = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';

    for (const [level, { timeMs }] of Object.entries(LEVELS)) {
      const start = performance.now();
      chooseMove(saveOf(level, fen));
      const time = performance.now() - start;
      // The extra is for a busy CI machine
      assert.ok(time < timeMs + 250, `${level} took ${Math.round(time)} ms`);
    }
  });

  test('plays its only legal move at once, and rejects a finished game', () => {
    assert.equal(choose('hard', 'k5r1/8/8/8/8/8/8/7K w - - 0 1', { maxPositions: 1 }), 'h1h2');
    assert.throws(() => choose('hard', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'));
  });
});
