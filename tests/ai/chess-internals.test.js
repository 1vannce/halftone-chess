import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Chess, DEFAULT_POSITION } from '../../vendor/chess.js/chess.js';

// The search uses these underscore methods of chess.js, which an update may
// change without notice. See src/ai/search.js.
const positions = {
  'the start': DEFAULT_POSITION,
  'castling on both sides': 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
  'en passant': '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
  'promotion with and without a capture': '1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1',
  'black to move in a busy position':
    'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R b KQkq - 0 1',
};

for (const [name, fen] of Object.entries(positions)) {
  test(`chess.js underscore methods agree with the public ones: ${name}`, () => {
    const chess = new Chess(fen);
    const before = { fen: chess.fen(), hash: chess._hash };
    const expected = chess.moves({ verbose: true }).map((move) => move.after);

    const reached = chess._moves().map((move) => {
      chess._makeMove(move);
      const after = chess.fen();
      assert.notEqual(chess._hash, before.hash);
      chess._undoMove();
      assert.deepEqual({ fen: chess.fen(), hash: chess._hash }, before);
      return after;
    });

    assert.deepEqual(reached.sort(), expected.sort());
  });
}
