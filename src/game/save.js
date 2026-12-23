// Saves a game as its settings and full move list. A position alone would lose
// the undo history and the repetition count.

import { Game } from './game.js';

const KEY = 'halftone-chess:game';
const VERSION = 1;

// Plain data that is safe to store as JSON. Moves look like 'e2e4' or 'e7e8q'.
export function toSave(game) {
  return {
    version: VERSION,
    settings: game.settings,
    moves: game.moves.map(({ from, to, promotion = '' }) => from + to + promotion),
  };
}

// Rebuilds a game by replaying its moves. Returns null if the save is damaged.
export function fromSave(save) {
  try {
    if (save.version !== VERSION) return null;
    const game = new Game(save.settings);
    for (const move of save.moves) {
      const played = game.move({
        from: move.slice(0, 2),
        to: move.slice(2, 4),
        promotion: move.slice(4) || undefined,
      });
      if (!played) return null;
    }
    game.isStarted = true;
    return game;
  } catch {
    return null;
  }
}

// Call after every move, undo and restart. Returns false if the browser blocks
// storage or it is full. The game carries on without a save.
export function saveGame(game, storage = browserStorage()) {
  game.isStarted = true;
  try {
    storage.setItem(KEY, JSON.stringify(toSave(game)));
    return true;
  } catch {
    return false;
  }
}

// Returns the saved game, or null if there is none that can be used
export function loadGame(storage = browserStorage()) {
  try {
    return fromSave(JSON.parse(storage.getItem(KEY)));
  } catch {
    return null;
  }
}

// Reading localStorage can throw on its own when the browser blocks it
function browserStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}
