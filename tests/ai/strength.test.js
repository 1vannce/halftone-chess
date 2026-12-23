import assert from 'node:assert/strict';
import { test } from 'node:test';

import { chooseMove } from '../../src/ai/choose-move.js';
import { Game } from '../../src/game/game.js';
import { toSave } from '../../src/game/save.js';
import { seededRandom } from './helpers.js';

// Far fewer than Hard gets through in its 2 seconds, so the real one is stronger
const MAX_POSITIONS = 3000;
const GAMES = 20;

// Plays one game and returns what Hard scored: 1, 0.5 or 0
function playGame(hardColor, random) {
  const sides = {
    w: new Game({ level: hardColor === 'w' ? 'hard' : 'easy' }).settings,
    b: new Game({ level: hardColor === 'b' ? 'hard' : 'easy' }).settings,
  };
  const game = new Game({ mode: 'two-player' });
  while (!game.result) {
    const save = { ...toSave(game), settings: sides[game.turn] };
    const move = chooseMove(save, { maxPositions: MAX_POSITIONS, random });
    assert.ok(game.move(move), `${JSON.stringify(move)} should be legal in ${game.fen}`);
  }
  if (!game.result.winner) return 0.5;
  return game.result.winner === hardColor ? 1 : 0;
}

test('Hard scores at least 18 out of 20 against Easy', (t) => {
  const random = seededRandom(1);
  let score = 0;
  for (let i = 0; i < GAMES; i++) score += playGame(i % 2 ? 'b' : 'w', random);

  t.diagnostic(`Hard scored ${score} out of ${GAMES}`);
  assert.ok(score >= 18, `Hard scored only ${score}`);
});
