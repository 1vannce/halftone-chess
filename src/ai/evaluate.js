// Scores a position in centipawns: 100 is worth one pawn. A positive score is
// good for the side to move. It only counts pieces and where they stand, so
// captures and checkmates are left to the search.

export const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// Bonus for each square, seen from White's side with rank 8 at the top.
// These are the well-known "simplified evaluation function" tables:
// https://www.chessprogramming.org/Simplified_Evaluation_Function
// prettier-ignore
const SQUARE_BONUS = {
  p: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 25, 25, 10,  5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
  ],
  n: [
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -30,  0, 10, 15, 15, 10,  0,-30,
    -30,  5, 15, 20, 20, 15,  5,-30,
    -30,  0, 15, 20, 20, 15,  0,-30,
    -30,  5, 10, 15, 15, 10,  5,-30,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50,
  ],
  b: [
    -20,-10,-10,-10,-10,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5, 10, 10,  5,  0,-10,
    -10,  5,  5, 10, 10,  5,  5,-10,
    -10,  0, 10, 10, 10, 10,  0,-10,
    -10, 10, 10, 10, 10, 10, 10,-10,
    -10,  5,  0,  0,  0,  0,  5,-10,
    -20,-10,-10,-10,-10,-10,-10,-20,
  ],
  r: [
     0,  0,  0,  0,  0,  0,  0,  0,
     5, 10, 10, 10, 10, 10, 10,  5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  0,  5,  5,  0,  0,  0,
  ],
  q: [
    -20,-10,-10, -5, -5,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5,  5,  5,  5,  0,-10,
     -5,  0,  5,  5,  5,  5,  0, -5,
      0,  0,  5,  5,  5,  5,  0, -5,
    -10,  5,  5,  5,  5,  5,  0,-10,
    -10,  0,  5,  0,  0,  0,  0,-10,
    -20,-10,-10, -5, -5,-10,-10,-20,
  ],
  k: [
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -20,-30,-30,-40,-40,-30,-30,-20,
    -10,-20,-20,-20,-20,-20,-20,-10,
     20, 20,  0,  0,  0,  0, 20, 20,
     20, 30, 10,  0,  0, 10, 30, 20,
  ],
};

// With few pieces left the king is safe in the center and useful there
// prettier-ignore
const KING_ENDGAME_BONUS = [
  -50,-40,-30,-20,-20,-30,-40,-50,
  -30,-20,-10,  0,  0,-10,-20,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-30,  0,  0,  0,  0,-30,-30,
  -50,-30,-30,-30,-30,-30,-30,-50,
];

// A side is in the endgame when its opponent has at most this much besides
// pawns and king: a queen and one small piece, or two rooks and one
const ENDGAME_MATERIAL = 1330;

// chess.js numbers squares 0 to 127 with 16 to a row, and keeps rank 8 first.
// Half of each row is off the board, marked by the 0x88 bits.
export function evaluate(chess) {
  const board = chess._board;
  const score = { w: 0, b: 0 };
  const material = { w: 0, b: 0 }; // without pawns
  let pieceCount = 0;

  for (let square = 0; square < 120; square++) {
    if (square & 0x88) {
      square += 7;
      continue;
    }
    const piece = board[square];
    if (!piece) continue;
    pieceCount++;
    if (piece.type === 'k') continue;
    score[piece.color] += PIECE_VALUES[piece.type];
    score[piece.color] += SQUARE_BONUS[piece.type][tableIndex(square, piece.color)];
    if (piece.type !== 'p') material[piece.color] += PIECE_VALUES[piece.type];
  }

  if (pieceCount <= 4 && chess.isInsufficientMaterial()) return 0;

  for (const color of ['w', 'b']) {
    const enemy = color === 'w' ? 'b' : 'w';
    const table = material[enemy] <= ENDGAME_MATERIAL ? KING_ENDGAME_BONUS : SQUARE_BONUS.k;
    score[color] += table[tableIndex(chess._kings[color], color)];
    // The enemy has only pawns left: walk our king closer, to help checkmate
    if (material[enemy] === 0 && material[color] >= PIECE_VALUES.r) {
      score[color] -= 10 * kingDistance(chess._kings);
    }
  }

  return chess._turn === 'w' ? score.w - score.b : score.b - score.w;
}

// Black uses the same table upside down
function tableIndex(square, color) {
  const row = square >> 4;
  return (color === 'w' ? row : 7 - row) * 8 + (square & 7);
}

function kingDistance({ w, b }) {
  return Math.max(Math.abs((w >> 4) - (b >> 4)), Math.abs((w & 7) - (b & 7)));
}
