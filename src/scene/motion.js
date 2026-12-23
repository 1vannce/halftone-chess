// How the pieces move: they hop, squash and stretch, the tile they land on dips,
// and a captured piece bursts into dots.
// The pieces are made again after every move, already in their new places. So a hop
// only knows its squares, and dropping it at any moment leaves the board right.
import { MathUtils } from '../../vendor/three/three.module.js';
import { PIECE_NAMES } from '../board2d/pieces.js';
import { squarePosition } from './board.js';

const HOP = 0.4; // seconds in the air
const SETTLE = 0.45; // seconds until the piece and the tile are still again
const CASTLE_WAIT = 0.12; // the king jumps over the rook, so the rook goes first
const CASTLE_HEIGHT = 1.7; // in board squares
const TILE_DIP = 0.045; // less than the 0.06 that the tiles rise above the slab

const { lerp, smoothstep } = MathUtils;

// What a move from chess.js does on the board. Times are in seconds.
export function hopsOf(move) {
  const { from, to, color, captured, promotion } = move;
  const start = squarePosition(from);
  const end = squarePosition(to);
  const distance = Math.hypot(end.x - start.x, end.z - start.z);
  const hop = { from, to, promotion, wait: 0, height: 0.7 + 0.1 * distance };
  if (captured) {
    hop.captured = {
      square: move.isEnPassant() ? to[0] + from[1] : to,
      type: captured,
      color: color === 'w' ? 'b' : 'w',
    };
  }
  if (move.piece === 'n') hop.height = 1.4; // over the pieces in between

  const isKingside = move.isKingsideCastle();
  if (isKingside || move.isQueensideCastle()) {
    const rank = from[1];
    const [corner, file] = isKingside ? 'hf' : 'ad';
    const rook = { from: corner + rank, to: file + rank, wait: 0, height: hop.height };
    return [{ ...hop, wait: CASTLE_WAIT, height: CASTLE_HEIGHT }, rook];
  }
  return [hop];
}

// How a piece looks at a moment of its hop. "along" goes from 0 to 1. "stretch"
// is its height, and "dip" is how far it pushes the tile down.
export function poseAt(age, { wait, height }) {
  const along = MathUtils.clamp((age - wait) / HOP, 0, 1);
  if (along < 1) {
    const arc = Math.sin(along * Math.PI);
    return { along, y: arc * height, stretch: 1 + 0.18 * arc, dip: 0 };
  }
  const landed = age - wait - HOP;
  if (landed >= SETTLE) return { along, y: 0, stretch: 1, dip: 0 };
  const bounce = Math.exp(-9 * landed) * Math.sin(24 * landed) * (1 - landed / SETTLE);
  const dip = TILE_DIP * 1.6 * bounce;
  return { along, y: -dip, stretch: 1 - 0.38 * bounce, dip };
}

// pieces: from createPieces(). Each piece needs its square in "userData", and a
// captured piece that waits for its burst also needs "captured" there.
// sink(square, depth): pushes a tile down
export function createMotion({ pieces, burst, sink }) {
  let hops = [];

  const pieceOn = (square) =>
    pieces.object.children.find(
      ({ userData }) => userData.square === square && !userData.captured,
    );
  const capturedOn = (square) =>
    pieces.object.children.find(({ userData }) => userData.square === square && userData.captured);

  const isInAir = (hop) => hop.age < hop.wait + HOP;

  // Ends the flight. Without a burst, a captured piece just disappears.
  function land(hop, { withBurst }) {
    const { captured, promotion } = hop;
    if (captured) {
      capturedOn(captured.square)?.removeFromParent();
      if (withBurst) burst.start(captured.color, squarePosition(captured.square));
    }
    if (promotion) pieces.setKind(pieceOn(hop.to), PIECE_NAMES[promotion]);
  }

  // Call with a move that was just played, before the pieces are made again.
  function begin(move) {
    const added = hopsOf(move).map((hop) => ({ ...hop, age: 0 }));
    const squares = added.flatMap(({ from, to, captured }) => [from, to, captured?.square]);
    // A very fast reply can use a square where something still moves
    hops = hops.filter((hop) => {
      if (!squares.includes(hop.to) && !squares.includes(hop.captured?.square)) return true;
      if (isInAir(hop)) land(hop, { withBurst: true });
      sink(hop.to, 0);
      return false;
    });
    hops.push(...added);
  }

  // Drops everything that moves, for an undo or a new game
  function stop() {
    for (const { to } of hops) sink(to, 0);
    hops = [];
    burst.stop();
  }

  // Captured pieces that still stand there until the other piece lands
  const waiting = () => hops.filter(isInAir).flatMap(({ captured }) => captured ?? []);

  function place(hop) {
    const piece = pieceOn(hop.to);
    const from = squarePosition(hop.from);
    const to = squarePosition(hop.to);
    const { along, y, stretch, dip } = poseAt(hop.age, hop);
    const width = 1 / Math.sqrt(stretch);
    piece.position.set(lerp(from.x, to.x, along), y, lerp(from.z, to.z, along));
    piece.scale.set(width, stretch, width);
    sink(hop.to, dip);
    if (along === 1) return;

    // It is still a pawn until it lands
    if (hop.promotion) pieces.setKind(piece, 'pawn');
    if (hop.captured) {
      const flat = smoothstep(along, 0.75, 1);
      capturedOn(hop.captured.square)?.scale.set(1 + 0.2 * flat, 1 - 0.75 * flat, 1 + 0.2 * flat);
    }
  }

  // "seconds" is the time since the last update, or Infinity to skip the motion.
  // Returns true when a piece moved.
  function update(seconds) {
    burst.update(seconds);
    if (!hops.length) return false;
    for (const hop of hops) {
      const wasInAir = isInAir(hop);
      hop.age += seconds;
      if (wasInAir && !isInAir(hop)) land(hop, { withBurst: seconds < Infinity });
      place(hop);
    }
    hops = hops.filter(({ age, wait }) => age < wait + HOP + SETTLE);
    return true;
  }

  return {
    begin,
    stop,
    waiting,
    update,
    isFlying: () => hops.some(isInAir),
    // Also true while a piece settles after its landing
    isBusy: () => hops.length > 0,
  };
}
