// Looks ahead through the moves and scores them. The score of a move is what is
// left after both sides play their best replies.
//
// This uses the underscore methods inside chess.js. The public ones also write
// out move names and full positions, which makes them about 30 times slower.
// They are safe here because chess.js is a pinned copy in vendor/. After an
// update, tests/ai/chess-internals.test.js shows if they changed.

import { evaluate, PIECE_VALUES } from './evaluate.js';

const CHECKMATE = 100_000;
const OUT_OF_BUDGET = Symbol('out of budget');

export class Search {
  #chess;
  #budget;
  #followCaptures;
  #visited; // positions already on the board, in the game and in this line

  // budget: call it once per position. It returns false when it is time to stop.
  constructor(chess, visited, { budget, followCaptures }) {
    this.#chess = chess;
    this.#visited = visited;
    this.#budget = budget;
    this.#followCaptures = followCaptures;
  }

  // Returns the best moves, best first: every one within `variety` centipawns
  // of the best. Goes one level deeper at a time, so that it always has an
  // answer when the budget runs out. The chess object cannot be used after.
  bestMoves(moves, { maxDepth, variety }) {
    let ordered = [...moves].sort(byCapture);
    let best = ordered.slice(0, 1);
    try {
      for (let depth = 1; depth <= maxDepth; depth++) {
        const scored = [];
        for (const move of ordered) {
          const top = scored[0]?.score ?? -Infinity;
          const score = -this.#play(move, depth - 1, 1, -Infinity, variety - top);
          if (score <= top - variety && scored.length) continue;
          scored.push({ move, score });
          scored.sort((a, b) => b.score - a.score);
          best = scored.filter((item) => item.score >= scored[0].score - variety)
            .map((item) => item.move);
        }
        ordered = [...best, ...ordered.filter((move) => !best.includes(move))];
        if (Math.abs(scored[0].score) > CHECKMATE - 1000) break; // checkmate found
      }
    } catch (error) {
      if (error !== OUT_OF_BUDGET) throw error;
    }
    return best;
  }

  // Plays a move, scores the position for the side now to move, takes it back
  #play(move, depth, ply, alpha, beta) {
    const chess = this.#chess;
    chess._makeMove(move);
    const score = this.#score(depth, ply, alpha, beta);
    chess._undoMove();
    return score;
  }

  // Alpha is what the side to move can already get elsewhere. Beta is what the
  // other side can already get, so a score above it will never be allowed.
  #score(depth, ply, alpha, beta) {
    if (!this.#budget()) throw OUT_OF_BUDGET;
    const chess = this.#chess;
    // Coming back to a position leads to a draw by repetition
    const position = chess._hash;
    if (this.#visited.has(position)) return 0;

    if (depth === 0 && this.#followCaptures) return this.#scoreCaptures(ply, alpha, beta);

    const moves = chess._moves();
    if (moves.length === 0) return chess.isCheck() ? ply - CHECKMATE : 0;
    if (chess.isDrawByFiftyMoves()) return 0;
    if (depth === 0) return evaluate(chess);

    this.#visited.add(position);
    let best = -Infinity;
    for (const move of moves.sort(byCapture)) {
      best = Math.max(best, -this.#play(move, depth - 1, ply + 1, -beta, -Math.max(alpha, best)));
      if (best >= beta) break;
    }
    this.#visited.delete(position);
    return best;
  }

  // Plays out captures until the board is quiet, so that a search does not stop
  // in the middle of a trade. The side to move may also choose not to capture.
  #scoreCaptures(ply, alpha, beta) {
    const chess = this.#chess;
    const inCheck = chess.isCheck();
    const color = chess._turn;
    let best = inCheck ? ply - CHECKMATE : evaluate(chess);
    if (best >= beta) return best;

    const moves = chess._moves({ legal: false });
    const forcing = inCheck ? moves : moves.filter((move) => move.captured || move.promotion === 'q');
    for (const move of forcing.sort(byCapture)) {
      if (!this.#budget()) throw OUT_OF_BUDGET;
      chess._makeMove(move);
      if (!chess._isKingAttacked(color)) {
        best = Math.max(best, -this.#scoreCaptures(ply + 1, -beta, -Math.max(alpha, best)));
      }
      chess._undoMove();
      if (best >= beta) break;
    }
    return best;
  }
}

// Good captures first: a big piece taken by a small one. The sooner a strong
// move is tried, the more of the others can be skipped.
function byCapture(a, b) {
  return captureOrder(b) - captureOrder(a);
}

function captureOrder({ captured, promotion, piece }) {
  if (!captured && !promotion) return 0;
  return 10 * (PIECE_VALUES[captured] ?? 0) + (PIECE_VALUES[promotion] ?? 0) - PIECE_VALUES[piece] / 10 + 1000;
}
