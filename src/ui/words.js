// What the game says in words, on screen and to screen readers.

import { PIECE_NAMES } from '../board2d/pieces.js';

const COLORS = { w: 'White', b: 'Black' };

const DRAWS = {
  stalemate: (turn) => `Stalemate. ${COLORS[turn]} has no legal move and is not in check.`,
  'threefold-repetition': () => 'The same position came up three times.',
  'fifty-moves': () => '50 moves by each side with no capture or pawn move.',
  'insufficient-material': () => 'Neither side has enough pieces left to checkmate.',
};

export function playerName(color, { mode, playerColor, level }) {
  if (mode === 'two-player') return COLORS[color];
  return color === playerColor ? 'You' : `Computer, ${level}`;
}

// The headline and the smaller line under it
export function statusWords(game) {
  const { result, turn, inCheck } = game;
  const { mode, playerColor } = game.settings;

  if (result?.reason === 'checkmate') {
    if (mode === 'two-player') return { title: 'Checkmate', detail: `${COLORS[result.winner]} wins.` };
    return {
      title: 'Checkmate',
      detail: result.winner === playerColor ? 'You win.' : 'The computer wins.',
    };
  }
  if (result) return { title: 'Draw', detail: DRAWS[result.reason](turn) };

  const title = mode === 'two-player' ? `${COLORS[turn]} to move` : 'Your move';
  return {
    title: game.isComputerTurn ? 'Computer is thinking' : title,
    detail: inCheck ? `${COLORS[turn]} is in check.` : '',
  };
}

// 'White pawn takes rook on a8 and becomes a queen.'
export function moveWords({ color, piece, from, to, captured, promotion, san }) {
  if (san.startsWith('O-O-O')) return `${COLORS[color]} castles queenside.`;
  if (san.startsWith('O-O')) return `${COLORS[color]} castles kingside.`;

  const action = captured ? `takes ${PIECE_NAMES[captured]} on ${to}` : `from ${from} to ${to}`;
  const change = promotion ? ` and becomes a ${PIECE_NAMES[promotion]}` : '';
  return `${COLORS[color]} ${PIECE_NAMES[piece]} ${action}${change}.`;
}
