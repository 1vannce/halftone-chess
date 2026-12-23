import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PIECE_NAMES } from '../src/board2d/pieces.js';
import { Game } from '../src/game/game.js';
import { squarePosition } from '../src/scene/board.js';
import { createMotion, hopsOf, poseAt } from '../src/scene/motion.js';
import { pieceShape } from '../src/scene/piece-shapes.js';
import { createPieces } from '../src/scene/pieces.js';

const FRAME = 1 / 60;
const LONGEST = 1.1; // seconds that any move takes

// Plays moves written as 'e2e4 e7e5', with a letter at the end for a promotion
function play(text, game = new Game({ mode: 'two-player' })) {
  for (const move of text.split(' ')) {
    const played = game.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
    assert.ok(played, `${move} is not legal`);
  }
  return game;
}

const lastHops = (text) => hopsOf(play(text).moves.at(-1));

// Pieces for a game, as board3d.js makes them after every move
function setUp(text) {
  const game = play(text);
  const pieces = createPieces();
  const bursts = [];
  const depths = {};
  const motion = createMotion({
    pieces,
    burst: { start: (color) => bursts.push(color), stop() {}, update() {} },
    sink: (square, depth) => {
      depths[square] = depth;
    },
  });
  const show = () => {
    pieces.object.clear();
    const add = ({ square, type, color }, captured) => {
      const piece = pieces.add(color === 'w' ? 'white' : 'black', PIECE_NAMES[type], squarePosition(square));
      piece.userData = { square, type, captured };
    };
    for (const piece of game.pieces) add(piece, false);
    for (const piece of motion.waiting()) add(piece, true);
  };
  const move = (next) => {
    play(next, game);
    motion.begin(game.moves.at(-1));
    show();
  };
  const run = (seconds) => {
    for (let time = 0; time < seconds; time += FRAME) motion.update(FRAME);
  };
  const assertStill = () => {
    assert.equal(pieces.object.children.length, game.pieces.length);
    for (const { position, scale, userData, children } of pieces.object.children) {
      const { x, z } = squarePosition(userData.square);
      assert.deepEqual(position.toArray(), [x, 0, z]);
      assert.deepEqual(scale.toArray(), [1, 1, 1]);
      const shape = pieceShape(PIECE_NAMES[userData.type]);
      assert.equal(children[0].geometry.attributes.position.count, shape.body.attributes.position.count);
      assert.equal(children[1].position.y, shape.head);
    }
    for (const depth of Object.values(depths)) assert.equal(depth, 0);
  };
  return { motion, pieces, bursts, depths, move, run, assertStill };
}

const MOVES = {
  'a normal move': ['e2e4', 'e7e5'],
  'a capture by White': ['e2e4 d7d5', 'e4d5', 'b'],
  'a capture by Black': ['e2e4 d7d5 e4d5', 'd8d5', 'w'],
  'en passant by White': ['e2e4 a7a6 e4e5 d7d5', 'e5d6', 'b'],
  'en passant by Black': ['a2a3 e7e5 a3a4 e5e4 d2d4', 'e4d3', 'w'],
  'a capture with promotion by White': ['a2a4 b7b5 a4b5 a7a6 b5a6 h7h6 a6a7 h6h5', 'a7b8q', 'b'],
  'a capture with promotion by Black': [
    'h2h3 b7b5 h3h4 b5b4 h4h5 b4b3 h5h6 b3a2 h6g7',
    'a2b1n',
    'w',
  ],
  'castling on the king side': ['e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', 'e1g1'],
  'castling on the queen side': ['d2d4 d7d5 b1c3 b8c6 c1f4 c8f5 d1d2 d8d7 g1f3', 'e8c8'],
};

for (const [name, [before, last, lost]] of Object.entries(MOVES)) {
  test(`${name} ends with every piece in its place`, () => {
    const { bursts, move, run, assertStill } = setUp(before);
    move(last);
    run(0.2);
    assert.deepEqual(bursts, []);
    assert.throws(assertStill);
    run(LONGEST);
    assertStill();
    assert.deepEqual(bursts, lost ? [lost] : []);
  });

  test(`${name} is done at once with reduced motion`, () => {
    const { motion, bursts, move, assertStill } = setUp(before);
    move(last);
    assert.equal(motion.update(Infinity), true);
    assertStill();
    assert.equal(motion.update(Infinity), false);
    assert.deepEqual(bursts, []);
  });
}

test('a move that comes during another one leaves the pieces right', () => {
  // The reply takes the piece in the air, passes it, or needs the square it leaves
  for (const reply of ['d8d5', 'g8f6', 'd8d6']) {
    for (const wait of [0, 0.1, 0.3, 0.45, 0.7]) {
      const { bursts, move, run, assertStill } = setUp('e2e4 d7d5');
      move('e4d5');
      run(wait);
      move(reply);
      run(LONGEST);
      assertStill();
      assert.deepEqual(bursts, reply === 'd8d5' ? ['b', 'w'] : ['b']);
    }
  }
});

test('stopping puts the tile back', () => {
  const { motion, depths, move, run } = setUp('e2e4 e7e5');
  move('d2d4');
  run(0.45);
  assert.ok(depths.d4 > 0.01);
  motion.stop();
  assert.equal(depths.d4, 0);
  assert.equal(motion.isFlying(), false);
});

// How wide a piece is at each height, in steps of 0.05
function widths(kind) {
  const { position } = pieceShape(kind).body.attributes;
  const widest = Array(40).fill(0);
  for (let i = 0; i < position.count; i += 1) {
    const step = Math.floor(position.getY(i) / 0.05);
    if (step < 0) continue;
    widest[step] = Math.max(widest[step], Math.hypot(position.getX(i), position.getZ(i)));
  }
  return widest;
}

test('the king jumps over the rook, not through it', () => {
  const kingWidths = widths('king');
  const rookWidths = widths('rook');
  for (const name of ['castling on the king side', 'castling on the queen side']) {
    const [before, last] = MOVES[name];
    const [king, rook] = lastHops(`${before} ${last}`);
    const xAt = ({ from, to }, along) =>
      squarePosition(from).x + (squarePosition(to).x - squarePosition(from).x) * along;
    for (let time = 0; time < LONGEST; time += FRAME) {
      const kingPose = poseAt(time, king);
      const rookPose = poseAt(time, rook);
      const apart = Math.abs(xAt(king, kingPose.along) - xAt(rook, rookPose.along));
      rookWidths.forEach((rookWidth, step) => {
        const height = rookPose.y + step * 0.05 * rookPose.stretch - kingPose.y;
        const kingWidth = kingWidths[Math.floor(height / kingPose.stretch / 0.05)] ?? 0;
        if (!rookWidth || !kingWidth) return;
        assert.ok(rookWidth + kingWidth < apart + 0.05, `at ${time.toFixed(2)}, ${name}`);
      });
    }
  }
});

test('hops have no sudden jumps, and tiles stay above the slab', () => {
  let last = poseAt(0, { wait: 0, height: 1 });
  for (let time = 0; time < 1; time += 0.001) {
    const pose = poseAt(time, { wait: 0, height: 1 });
    assert.ok(Math.abs(pose.y - last.y) < 0.02);
    assert.ok(Math.abs(pose.stretch - last.stretch) < 0.02);
    assert.ok(pose.dip < 0.06);
    last = pose;
  }
});
