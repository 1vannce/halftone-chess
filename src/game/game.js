// The rules of one chess game: moves, undo, and how it ends.
// It knows nothing about the screen, the computer opponent or storage.

import { Chess, DEFAULT_POSITION } from '../../vendor/chess.js/chess.js';

export const MODES = ['computer', 'two-player'];
export const LEVELS = ['easy', 'medium', 'hard'];

const DEFAULT_SETTINGS = {
  mode: 'computer',
  playerColor: 'w', // the side the person plays in computer mode
  level: 'easy',
  startFen: DEFAULT_POSITION,
};

// The parts of a FEN that make two positions the same for repetition:
// pieces, side to move, castling rights and a legal en passant square.
// chess.js also counts an en passant capture that a pin makes illegal, so its
// own repetition check can miss a draw.
const positionKey = (fen) => fen.split(' ').slice(0, 4).join(' ');

export class Game {
  #chess;
  #settings;
  #moves = [];
  #positions = [];
  // False only for the first game of a new player, until save.js saves or loads it
  isStarted = false;

  // To restart, pass the old game's settings: new Game(game.settings)
  constructor(settings = {}) {
    const { mode, playerColor, level, startFen } = { ...DEFAULT_SETTINGS, ...settings };
    if (!MODES.includes(mode)) throw new Error(`Unknown mode: ${mode}`);
    if (!['w', 'b'].includes(playerColor)) throw new Error(`Unknown side: ${playerColor}`);
    if (!LEVELS.includes(level)) throw new Error(`Unknown level: ${level}`);

    this.#settings = { mode, playerColor, level, startFen };
    this.#chess = new Chess(startFen);
    this.#positions.push(positionKey(this.#chess.fen()));
  }

  get settings() {
    return { ...this.#settings };
  }

  get fen() {
    return this.#chess.fen();
  }

  // 'w' or 'b'
  get turn() {
    return this.#chess.turn();
  }

  get inCheck() {
    return this.#chess.inCheck();
  }

  get isComputerTurn() {
    const { mode, playerColor } = this.#settings;
    return mode === 'computer' && this.turn !== playerColor && !this.result;
  }

  // Every piece on the board, as { square, type, color }
  get pieces() {
    return this.#chess.board().flat().filter(Boolean);
  }

  // Every move so far. Each has from, to, piece, color and san, plus captured
  // and promotion when they apply. They are read-only, because saves use them.
  get moves() {
    return [...this.#moves];
  }

  // Captured piece types in order, listed under the color that lost them
  get captured() {
    const lost = { w: [], b: [] };
    for (const move of this.#moves) {
      if (move.captured) lost[move.color === 'w' ? 'b' : 'w'].push(move.captured);
    }
    return lost;
  }

  // null while the game is on, then { winner, reason }. A draw has no winner.
  get result() {
    const chess = this.#chess;
    if (chess.isCheckmate()) {
      return { winner: this.turn === 'w' ? 'b' : 'w', reason: 'checkmate' };
    }
    if (chess.isStalemate()) return { winner: null, reason: 'stalemate' };
    if (chess.isInsufficientMaterial()) return { winner: null, reason: 'insufficient-material' };
    if (this.#timesSeen() >= 3) return { winner: null, reason: 'threefold-repetition' };
    if (chess.isDrawByFiftyMoves()) return { winner: null, reason: 'fifty-moves' };
    return null;
  }

  // Legal moves from one square, or for every piece when no square is given.
  // A promotion appears four times, once for each piece it can become.
  legalMoves(square) {
    if (this.result) return [];
    return this.#chess.moves({ square, verbose: true });
  }

  // True when this move needs the promotion picker first
  needsPromotion(from, to) {
    return this.legalMoves(from).some((move) => move.to === to && move.promotion);
  }

  // Plays a move and returns it. Returns null and changes nothing if the move
  // is illegal, the game is over, or a promotion piece (q, r, b or n) is missing.
  move({ from, to, promotion }) {
    const isLegal = this.legalMoves(from).some(
      (move) =>
        move.from === from &&
        move.to === to &&
        (!move.promotion || move.promotion === promotion),
    );
    if (!isLegal) return null;

    const move = Object.freeze(this.#chess.move({ from, to, promotion }));
    this.#moves.push(move);
    this.#positions.push(positionKey(this.fen));
    return move;
  }

  get canUndo() {
    const { mode, playerColor } = this.#settings;
    if (mode === 'two-player') return this.#moves.length > 0;
    return this.#moves.some((move) => move.color === playerColor);
  }

  // Two players: takes back one move. Against the computer: takes back the
  // player's last move, and the computer's reply if there was one.
  // Returns the moves taken back, latest first.
  undo() {
    if (!this.canUndo) return [];
    const { mode, playerColor } = this.#settings;
    const undone = [];
    let move;
    do {
      this.#chess.undo();
      this.#positions.pop();
      move = this.#moves.pop();
      undone.push(move);
    } while (mode === 'computer' && move.color !== playerColor);
    return undone;
  }

  #timesSeen() {
    const current = this.#positions.at(-1);
    return this.#positions.filter((position) => position === current).length;
  }
}
