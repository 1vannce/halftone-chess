import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';

import { Game } from '../../src/game/game.js';
import { fromSave, loadGame, saveGame, toSave } from '../../src/game/save.js';

// A stand-in for localStorage
function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
  };
}

function play(game, moves) {
  for (const text of moves.split(' ')) {
    const move = { from: text.slice(0, 2), to: text.slice(2, 4), promotion: text[4] };
    assert.ok(game.move(move), `${text} should be legal`);
  }
  return game;
}

describe('save and load', () => {
  test('brings back the settings, position and move list', () => {
    const storage = memoryStorage();
    const game = play(new Game({ playerColor: 'b', level: 'hard' }), 'e2e4 d7d5 e4d5');

    assert.equal(saveGame(game, storage), true);
    const loaded = loadGame(storage);

    assert.deepEqual(loaded.settings, game.settings);
    assert.equal(loaded.fen, game.fen);
    assert.deepEqual(loaded.moves, game.moves);
    assert.deepEqual(loaded.captured, game.captured);
    assert.equal(loaded.undo().length, 2);
  });

  test('keeps the repetition count', () => {
    const storage = memoryStorage();
    const game = play(new Game({ mode: 'two-player' }), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
    saveGame(game, storage);

    const loaded = play(loadGame(storage), 'f6g8');
    assert.equal(loaded.result.reason, 'threefold-repetition');
  });

  test('keeps the piece chosen in a promotion', () => {
    const storage = memoryStorage();
    const startFen = '7k/P7/8/8/8/8/8/K7 w - - 0 1';
    const game = play(new Game({ mode: 'two-player', startFen }), 'a7a8r');
    saveGame(game, storage);

    assert.equal(loadGame(storage).fen, game.fen);
  });

  test('keeps a finished game finished', () => {
    const storage = memoryStorage();
    saveGame(play(new Game(), 'f2f3 e7e5 g2g4 d8h4'), storage);

    assert.deepEqual(loadGame(storage).result, { winner: 'b', reason: 'checkmate' });
  });

  test('returns null when nothing is saved', () => {
    assert.equal(loadGame(memoryStorage()), null);
  });

  test('turns a game into plain data and back', () => {
    const game = play(new Game(), 'e2e4 e7e5');
    const save = JSON.parse(JSON.stringify(toSave(game)));

    assert.deepEqual(save.moves, ['e2e4', 'e7e5']);
    assert.equal(fromSave(save).fen, game.fen);
  });
});

describe('damaged saves', () => {
  const good = toSave(play(new Game(), 'e2e4 e7e5'));
  const damaged = {
    nothing: null,
    'another version': { ...good, version: 99 },
    'no move list': { ...good, moves: undefined },
    'an illegal move': { ...good, moves: ['e2e4', 'e7e4'] },
    'a move that is not text': { ...good, moves: [42] },
    'unknown settings': { ...good, settings: { mode: 'online' } },
    'a bad start position': { ...good, settings: { ...good.settings, startFen: 'x' } },
  };
  for (const [name, save] of Object.entries(damaged)) {
    test(`${name} gives null`, () => assert.equal(fromSave(save), null));
  }

  test('text that is not JSON gives null', () => {
    assert.equal(loadGame({ getItem: () => '{oops' }), null);
  });
});

describe('blocked storage', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const setLocalStorage = (descriptor) =>
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...descriptor });
  const block = () => {
    throw new Error('Blocked');
  };

  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });

  function playsWithoutSaving() {
    const game = play(new Game(), 'e2e4');
    assert.equal(saveGame(game), false);
    assert.equal(loadGame(), null);
    play(game, 'e7e5');
    assert.equal(game.moves.length, 2);
  }

  test('the game works when storage is missing', () => {
    setLocalStorage({ value: undefined });
    playsWithoutSaving();
  });

  test('the game works when touching localStorage throws', () => {
    setLocalStorage({ get: block });
    playsWithoutSaving();
  });

  test('the game works when reading and writing throw', () => {
    setLocalStorage({ value: { getItem: block, setItem: block } });
    playsWithoutSaving();
  });

  test('uses localStorage when it works', () => {
    setLocalStorage({ value: memoryStorage() });
    const game = play(new Game(), 'e2e4');

    assert.equal(saveGame(game), true);
    assert.equal(loadGame().fen, game.fen);
  });
});
