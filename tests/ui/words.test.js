import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { Game } from '../../src/game/game.js';
import { moveWords, statusWords } from '../../src/ui/words.js';

function play(settings, moves) {
  const game = new Game(settings);
  for (const text of moves.split(' ').filter(Boolean)) {
    const move = { from: text.slice(0, 2), to: text.slice(2, 4), promotion: text[4] };
    assert.ok(game.move(move), `${text} should be legal`);
  }
  return game;
}

const twoPlayers = (startFen, moves = '') => play({ mode: 'two-player', startFen }, moves);
const start = new Game().settings.startFen;

describe('status', () => {
  test('says whose turn it is', () => {
    assert.equal(statusWords(twoPlayers(start, 'e2e4')).title, 'Black to move');
    assert.equal(statusWords(new Game()).title, 'Your move');
    assert.equal(statusWords(play({}, 'e2e4')).title, 'Computer is thinking');
  });

  test('says who is in check', () => {
    const game = twoPlayers(start, 'e2e4 f7f6 d1h5');
    assert.equal(statusWords(game).detail, 'Black is in check.');
  });

  test('says who won', () => {
    const moves = 'f2f3 e7e5 g2g4 d8h4';
    assert.deepEqual(statusWords(twoPlayers(start, moves)), {
      title: 'Checkmate',
      detail: 'Black wins.',
    });
    assert.equal(statusWords(play({}, moves)).detail, 'The computer wins.');
    assert.equal(statusWords(play({ playerColor: 'b' }, moves)).detail, 'You win.');
  });

  const draws = {
    'Stalemate. Black has no legal move and is not in check.': twoPlayers('k7/8/1Q6/8/8/8/8/K7 b - - 0 1'),
    'The same position came up three times.': twoPlayers(
      start,
      'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8',
    ),
    '50 moves by each side with no capture or pawn move.': twoPlayers(
      '4k3/8/8/8/8/8/8/4K2R w - - 99 80',
      'h1h2',
    ),
    'Neither side has enough pieces left to checkmate.': twoPlayers('4k3/8/8/8/8/8/8/4K3 w - - 0 1'),
  };
  for (const [reason, game] of Object.entries(draws)) {
    test(`gives the reason for a draw: ${reason}`, () => {
      assert.deepEqual(statusWords(game), { title: 'Draw', detail: reason });
    });
  }
});

describe('moves in words', () => {
  const lastMove = (startFen, moves) => moveWords(twoPlayers(startFen, moves).moves.at(-1));

  test('covers plain moves, captures, castling and promotion', () => {
    assert.equal(lastMove(start, 'g1f3'), 'White knight from g1 to f3.');
    assert.equal(lastMove(start, 'e2e4 d7d5 e4d5'), 'White pawn takes pawn on d5.');
    assert.equal(lastMove('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1g1'), 'White castles kingside.');
    assert.equal(lastMove('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1c1'), 'White castles queenside.');
    assert.equal(
      lastMove('r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1', 'b7a8q'),
      'White pawn takes rook on a8 and becomes a queen.',
    );
  });
});
