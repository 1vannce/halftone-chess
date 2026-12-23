// Picks the computer's move for a saved game. It runs in the Web Worker, and in
// tests without one. It knows nothing about the screen.

import { Chess } from '../../vendor/chess.js/chess.js';
import { Search } from './search.js';

// maxDepth counts single moves, so 2 is one move by each side.
// variety: how many centipawns below the best a move may be and still be picked.
export const LEVELS = {
  easy: { timeMs: 500, maxDepth: 1, followCaptures: false, variety: 0, mistakeChance: 0.25 },
  medium: { timeMs: 1000, maxDepth: 2, followCaptures: false, variety: 20, mistakeChance: 0 },
  hard: { timeMs: 2000, maxDepth: 64, followCaptures: true, variety: 0, mistakeChance: 0 },
};

// save: the plain data from toSave() in src/game/save.js.
// maxPositions replaces the time limit in tests, so a slow machine cannot
// change the result. random is replaced there too.
export function chooseMove(save, { maxPositions, random = Math.random } = {}) {
  const level = LEVELS[save.settings.level];
  const budget = maxPositions ? positionBudget(maxPositions) : timeBudget(level.timeMs);
  const { chess, visited } = replay(save);

  // Shuffled, so that equally good moves take turns
  const moves = shuffle(chess._moves(), random);
  if (moves.length === 0) throw new Error('There is no legal move to choose');
  if (moves.length === 1) return toPlainMove(moves[0]);

  let choices = new Search(chess, visited, { ...level, budget }).bestMoves(moves, level);
  if (random() < level.mistakeChance) {
    const weaker = moves.filter((move) => !choices.includes(move));
    if (weaker.length > 0) choices = weaker;
  }
  return toPlainMove(choices[Math.floor(random() * choices.length)]);
}

// The full move list matters, because it shows which positions would repeat
function replay({ settings, moves }) {
  const chess = new Chess(settings.startFen);
  const visited = new Set([chess._hash]);
  for (const move of moves) {
    chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
    visited.add(chess._hash);
  }
  return { chess, visited };
}

function timeBudget(timeMs) {
  const end = performance.now() + timeMs;
  return () => performance.now() < end;
}

function positionBudget(maxPositions) {
  let left = maxPositions;
  return () => left-- > 0;
}

function shuffle(items, random) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function toPlainMove({ from, to, promotion }) {
  return { from: squareName(from), to: squareName(to), promotion };
}

// chess.js numbers squares 0 to 127, 16 to a row, starting at a8
const squareName = (square) => 'abcdefgh'[square & 7] + (8 - (square >> 4));
