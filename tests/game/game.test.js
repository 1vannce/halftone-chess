import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { Game } from '../../src/game/game.js';

const twoPlayers = (startFen) => new Game({ mode: 'two-player', ...(startFen && { startFen }) });

// Plays moves written as 'e2e4 e7e5', and fails the test if one is illegal
function play(game, moves) {
  for (const text of moves.split(' ')) {
    const move = { from: text.slice(0, 2), to: text.slice(2, 4), promotion: text[4] };
    assert.ok(game.move(move), `${text} should be legal`);
  }
  return game;
}

const pieceOn = (game, square) => {
  const piece = game.pieces.find((item) => item.square === square);
  return piece ? piece.color + piece.type : null;
};

const targets = (game, square) => game.legalMoves(square).map((move) => move.to).sort();

describe('new game', () => {
  test('starts as White on Easy against the computer', () => {
    const game = new Game();

    assert.equal(game.settings.mode, 'computer');
    assert.equal(game.settings.playerColor, 'w');
    assert.equal(game.settings.level, 'easy');
    assert.equal(game.turn, 'w');
    assert.equal(game.pieces.length, 32);
    assert.equal(game.result, null);
    assert.equal(game.isComputerTurn, false);
  });

  test('gives the computer the first move when the player picks Black', () => {
    const game = new Game({ playerColor: 'b' });

    assert.equal(game.isComputerTurn, true);
    play(game, 'e2e4');
    assert.equal(game.isComputerTurn, false);
  });

  test('rejects unknown settings', () => {
    assert.throws(() => new Game({ mode: 'online' }));
    assert.throws(() => new Game({ playerColor: 'white' }));
    assert.throws(() => new Game({ level: 'expert' }));
    assert.throws(() => new Game({ startFen: 'not a position' }));
  });

  test('restarts from the settings of the old game', () => {
    const old = play(new Game({ playerColor: 'b', level: 'hard' }), 'e2e4 e7e5');
    const game = new Game(old.settings);

    assert.deepEqual(game.settings, old.settings);
    assert.equal(game.moves.length, 0);
  });
});

describe('moves', () => {
  test('lists the legal squares for one piece', () => {
    const game = new Game();

    assert.deepEqual(targets(game, 'e2'), ['e3', 'e4']);
    assert.deepEqual(targets(game, 'g1'), ['f3', 'h3']);
    assert.deepEqual(targets(game, 'e7'), []);
    assert.deepEqual(targets(game, 'e4'), []);
  });

  test('an illegal move changes nothing', () => {
    const game = new Game();
    const before = game.fen;

    assert.equal(game.move({ from: 'e2', to: 'e5' }), null);
    assert.equal(game.move({ from: 'e7', to: 'e5' }), null);
    assert.equal(game.move({ to: 'e4' }), null);
    assert.equal(game.move({ from: 'e2' }), null);
    assert.equal(game.fen, before);
    assert.equal(game.moves.length, 0);
  });

  test('played moves cannot be changed from outside', () => {
    const game = new Game();
    const move = game.move({ from: 'e2', to: 'e4' });

    assert.throws(() => { move.to = 'e5'; }, TypeError);
    assert.throws(() => { game.moves[0].to = 'e5'; }, TypeError);
    assert.equal(game.moves[0].to, 'e4');
  });

  test('keeps the move list and the captured pieces', () => {
    const game = play(twoPlayers(), 'e2e4 d7d5 e4d5 d8d5 b1c3 d5e5');

    assert.deepEqual(game.moves.map((move) => move.san), ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qe5+']);
    assert.deepEqual(game.captured, { w: ['p'], b: ['p'] });
    assert.equal(game.inCheck, true);
  });
});

describe('castling', () => {
  const ready = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';

  test('moves the king and the rook on both sides', () => {
    const game = play(twoPlayers(ready), 'e1g1 e8c8');

    assert.equal(pieceOn(game, 'g1'), 'wk');
    assert.equal(pieceOn(game, 'f1'), 'wr');
    assert.equal(pieceOn(game, 'h1'), null);
    assert.equal(pieceOn(game, 'c8'), 'bk');
    assert.equal(pieceOn(game, 'd8'), 'br');
    assert.equal(pieceOn(game, 'a8'), null);
  });

  test('is not allowed through an attacked square', () => {
    const game = twoPlayers('r3kr2/8/8/8/8/8/8/R3K2R w KQq - 0 1');

    assert.equal(game.move({ from: 'e1', to: 'g1' }), null);
    assert.ok(game.move({ from: 'e1', to: 'c1' }));
  });

  test('is not allowed after the king has moved and come back', () => {
    const game = play(twoPlayers(ready), 'e1e2 a8b8 e2e1 b8a8');

    assert.equal(game.move({ from: 'e1', to: 'g1' }), null);
  });

  test('undo puts both pieces and the right to castle back', () => {
    const game = play(twoPlayers(ready), 'e1g1');
    game.undo();

    assert.equal(game.fen, ready);
    assert.ok(game.move({ from: 'e1', to: 'c1' }));
  });
});

describe('en passant', () => {
  test('captures the pawn that just passed', () => {
    const game = play(twoPlayers(), 'e2e4 a7a6 e4e5 d7d5 e5d6');

    assert.equal(pieceOn(game, 'd6'), 'wp');
    assert.equal(pieceOn(game, 'd5'), null);
    assert.deepEqual(game.captured, { w: [], b: ['p'] });

    game.undo();
    assert.equal(pieceOn(game, 'e5'), 'wp');
    assert.equal(pieceOn(game, 'd5'), 'bp');
    assert.ok(game.move({ from: 'e5', to: 'd6' }));
  });

  test('is only allowed on the very next move', () => {
    const game = play(twoPlayers(), 'e2e4 a7a6 e4e5 d7d5 h2h3 h7h6');

    assert.equal(game.move({ from: 'e5', to: 'd6' }), null);
  });
});

describe('promotion', () => {
  const ready = '1n5k/P7/8/8/8/8/8/K7 w - - 0 1';

  test('knows which moves need the picker', () => {
    const game = twoPlayers(ready);

    assert.equal(game.needsPromotion('a7', 'a8'), true);
    assert.equal(game.needsPromotion('a7', 'b8'), true);
    assert.equal(game.needsPromotion('a7', 'a6'), false);
    assert.equal(game.needsPromotion('a1', 'a2'), false);
  });

  for (const piece of ['q', 'r', 'b', 'n']) {
    test(`can become ${piece}`, () => {
      const game = play(twoPlayers(ready), `a7a8${piece}`);

      assert.equal(pieceOn(game, 'a8'), `w${piece}`);
      assert.equal(pieceOn(game, 'a7'), null);
      game.undo();
      assert.equal(game.fen, ready);
    });
  }

  test('does nothing without a valid piece', () => {
    const game = twoPlayers(ready);

    assert.equal(game.move({ from: 'a7', to: 'a8' }), null);
    assert.equal(game.move({ from: 'a7', to: 'a8', promotion: 'k' }), null);
    assert.equal(game.fen, ready);
  });
});

describe('undo', () => {
  test('takes back one move with two players', () => {
    const game = play(twoPlayers(), 'e2e4 e7e5');

    assert.deepEqual(game.undo().map((move) => move.san), ['e5']);
    assert.equal(game.turn, 'b');
    assert.equal(game.moves.length, 1);
  });

  test('takes back the reply and the player move against the computer', () => {
    const game = play(new Game(), 'e2e4 e7e5 g1f3 b8c6');

    assert.deepEqual(game.undo().map((move) => move.san), ['Nc6', 'Nf3']);
    assert.equal(game.turn, 'w');
    assert.equal(game.moves.length, 2);
  });

  test('takes back only the player move while the computer is thinking', () => {
    const game = play(new Game(), 'e2e4 e7e5 g1f3');

    assert.equal(game.isComputerTurn, true);
    assert.deepEqual(game.undo().map((move) => move.san), ['Nf3']);
    assert.equal(game.isComputerTurn, false);
  });

  test('takes back only the player move when it ended the game', () => {
    const game = play(new Game(), 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7');
    assert.equal(game.result.reason, 'checkmate');
    assert.equal(game.isComputerTurn, false);

    assert.deepEqual(game.undo().map((move) => move.san), ['Qxf7#']);
    assert.equal(game.result, null);
    assert.equal(game.turn, 'w');
  });

  test('takes back both moves when the computer ended the game', () => {
    const game = play(new Game(), 'f2f3 e7e5 g2g4 d8h4');
    assert.deepEqual(game.result, { winner: 'b', reason: 'checkmate' });

    assert.equal(game.undo().length, 2);
    assert.equal(game.result, null);
    assert.equal(game.turn, 'w');
  });

  test('keeps the first move of the computer when the player is Black', () => {
    const game = play(new Game({ playerColor: 'b' }), 'e2e4');
    assert.equal(game.canUndo, false);
    assert.deepEqual(game.undo(), []);

    play(game, 'e7e5 g1f3');
    assert.equal(game.undo().length, 2);
    assert.deepEqual(game.moves.map((move) => move.san), ['e4']);
  });

  test('does nothing at the start', () => {
    for (const game of [new Game(), twoPlayers()]) {
      assert.equal(game.canUndo, false);
      assert.deepEqual(game.undo(), []);
    }
  });
});

describe('game end', () => {
  test('checkmate names the winner and stops play', () => {
    const game = play(twoPlayers(), 'f2f3 e7e5 g2g4 d8h4');

    assert.deepEqual(game.result, { winner: 'b', reason: 'checkmate' });
    assert.deepEqual(game.legalMoves(), []);
  });

  test('stalemate is a draw', () => {
    const game = play(
      twoPlayers(),
      'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6',
    );

    assert.equal(game.inCheck, false);
    assert.deepEqual(game.result, { winner: null, reason: 'stalemate' });
  });

  test('the third time a position occurs is a draw', () => {
    const game = play(twoPlayers(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
    assert.equal(game.result, null);

    play(game, 'f6g8');
    assert.deepEqual(game.result, { winner: null, reason: 'threefold-repetition' });
    assert.equal(game.move({ from: 'e2', to: 'e4' }), null);
  });

  test('undo lowers the repetition count', () => {
    const game = play(twoPlayers(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
    game.undo();
    assert.equal(game.result, null);

    play(game, 'f6d5 g1f3 d5f6');
    assert.deepEqual(game.result, { winner: null, reason: 'threefold-repetition' });
  });

  test('losing the right to castle makes a different position', () => {
    // The first position has castling rights, so it does not count
    const game = play(
      twoPlayers('4k3/p7/8/8/8/8/P7/4K2R w K - 0 1'),
      'e1e2 e8e7 e2e1 e7e8 e1e2 e8e7 e2e1 e7e8',
    );
    assert.equal(game.result, null);

    play(game, 'e1e2');
    assert.equal(game.result.reason, 'threefold-repetition');
  });

  test('a legal en passant capture makes a different position', () => {
    // Right after e2e4 the d4 pawn can take on e3, so that position does not count
    const game = play(
      twoPlayers('3k4/8/8/8/3p4/8/4P3/4K3 w - - 0 1'),
      'e2e4 d8d7 e1d1 d7d8 d1e1 d8d7 e1d1 d7d8 d1e1',
    );
    assert.equal(game.result, null);

    play(game, 'd8d7');
    assert.equal(game.result.reason, 'threefold-repetition');
  });

  test('an en passant capture that a pin forbids does not make a different position', () => {
    // After e2e4 the d4 pawn could take on e3, but that would expose its king
    const game = play(
      twoPlayers('3k4/8/8/8/3p4/8/4P3/3RK3 w - - 0 1'),
      'e2e4 d8d7 d1d2 d7d8 d2d1 d8d7 d1d2 d7d8',
    );
    assert.equal(game.result, null);

    play(game, 'd2d1');
    assert.equal(game.result.reason, 'threefold-repetition');
  });

  test('50 moves by each side without a capture or pawn move is a draw', () => {
    const game = play(twoPlayers('4k3/p7/8/8/8/8/P7/4K2R w - - 98 80'), 'h1h2');
    assert.equal(game.result, null);

    play(game, 'e8e7');
    assert.deepEqual(game.result, { winner: null, reason: 'fifty-moves' });
  });

  test('a pawn move starts the 50-move count again', () => {
    const game = play(twoPlayers('4k3/p7/8/8/8/8/P7/4K2R w - - 98 80'), 'h1h2 a7a6 h2h1');

    assert.equal(game.result, null);
  });

  test('checkmate on the last of the 50 moves still wins', () => {
    const game = play(twoPlayers('7k/8/6K1/8/8/8/8/R7 w - - 99 80'), 'a1a8');

    assert.deepEqual(game.result, { winner: 'w', reason: 'checkmate' });
  });

  test('a capture that leaves too few pieces is a draw', () => {
    const game = play(twoPlayers('4k3/8/8/8/8/8/3p4/4K3 w - - 0 1'), 'e1d2');

    assert.deepEqual(game.result, { winner: null, reason: 'insufficient-material' });
  });

  const material = [
    ['king against king', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', true],
    ['king and bishop against king', '4k3/8/8/8/8/8/8/4KB2 w - - 0 1', true],
    ['king and knight against king', '4k3/8/8/8/8/8/8/4KN2 w - - 0 1', true],
    ['bishops on the same color', '2b1k3/8/8/8/8/8/8/4KB2 w - - 0 1', true],
    ['bishops on different colors', '4kb2/8/8/8/8/8/8/4KB2 w - - 0 1', false],
    ['two knights against king', '4k3/8/8/8/8/8/8/3NKN2 w - - 0 1', false],
    ['bishop against knight', '4kn2/8/8/8/8/8/8/4KB2 w - - 0 1', false],
    ['king and pawn against king', '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', false],
  ];
  for (const [name, fen, isDraw] of material) {
    test(`${name} ${isDraw ? 'is a draw' : 'plays on'}`, () => {
      assert.equal(twoPlayers(fen).result?.reason, isDraw ? 'insufficient-material' : undefined);
    });
  }
});
