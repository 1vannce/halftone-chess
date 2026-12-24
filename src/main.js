// Starts the game and connects the rules, the board, the menus and saving.

import { pickMove } from './ai/pick-move.js';
import { createPlayer } from './audio/player.js';
import { moveSounds } from './audio/sounds.js';
import { createBoard } from './board2d/board.js';
import { Game } from './game/game.js';
import { fromSave, loadGame, saveGame, toSave } from './game/save.js';
import { askNewGame, askPromotion } from './ui/dialogs.js';
import { updatePanel } from './ui/panel.js';
import { loadPreference, savePreference } from './ui/preferences.js';
import { isSoundOn, setUpSound } from './ui/sound.js';
import { setUpTheme } from './ui/theme.js';
import { moveWords, statusWords } from './ui/words.js';

const find = (id) => document.getElementById(id);
const turnBoard = find('turn-board');
const sounds = createPlayer({ muted: !isSoundOn() });

// The sounds of the last move that did not play yet. On the 3D board they wait for the
// landing and for the big word.
let waiting = {};

function playSounds(moment) {
  sounds.play(waiting[moment] ?? []);
  delete waiting[moment];
}

let game;
let thinking = new AbortController();

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const announce = (text) => {
  find('announcer').textContent = text;
};

const board = createBoard(find('board'), { onMove: playerMove, announce });

// The 3D board, or null while it loads and when this browser cannot show it.
// The flat board then does the work, see CSS for body[data-board].
// On a fast connection 3D is ready within LOAD_TIME, so the flat board never flashes by.
const LOAD_TIME = 1000;
let board3d = null;

const useBoard = (name) => {
  document.body.dataset.board = name;
};

async function load3d() {
  const slow = setTimeout(() => useBoard('flat'), LOAD_TIME);
  try {
    const { createBoard3d } = await import('./scene/board3d.js');
    board3d = createBoard3d(find('board'), {
      onLost: () => useBoard('flat'),
      onRestored: () => useBoard('3d'),
      onLanding: () => playSounds('landing'),
      onEnding: () => playSounds('ending'),
    });
    board3d.applyTheme(document.body.dataset.theme);
    // Not show(), which would drop the piece that the player may have selected
    board3d.update({ game, flipped: isFlipped() });
    useBoard('3d');
    board3d.start();
  } catch (error) {
    console.warn('No 3D here, so the flat board is used.', error);
    board3d = null;
    useBoard('flat');
  } finally {
    clearTimeout(slow);
  }
}

// Which side sits at the top of the screen changes with the player
function isFlipped() {
  const { mode, playerColor } = game.settings;
  if (mode === 'computer') return playerColor === 'b';
  // When a game ends, the board stays with the player who made the last move
  const viewer = game.result ? game.moves.at(-1)?.color : game.turn;
  return turnBoard.checked && viewer === 'b';
}

function show() {
  const flipped = isFlipped();
  board.update({ game, flipped, locked: game.isComputerTurn || Boolean(game.result) });
  board3d?.update({ game, flipped });
  updatePanel(game, { flipped });
}

// Call after anything that changes the game
function changed(news, newSounds = {}) {
  waiting = newSounds;
  saveGame(game);
  show();
  const { title, detail } = statusWords(game);
  announce(`${news} ${title}. ${detail}`);
  computerMove();
}

function play(move) {
  const played = game.move(move);
  // When a reply comes before the last piece has landed
  playSounds('landing');
  const names = moveSounds(game, played);
  const ending = game.result ? [names.pop()] : [];
  changed(moveWords(played), { landing: names, ending });
  // Nothing hops on the flat board, also when the browser has just taken 3D away
  const isFlat = !board3d || document.body.dataset.board === 'flat';
  if (isFlat) ['landing', 'ending'].forEach(playSounds);
}

async function playerMove(from, to) {
  let promotion;
  if (game.needsPromotion(from, to)) {
    promotion = await askPromotion(game.turn);
    if (!promotion) return;
  }
  play({ from, to, promotion });
}

async function computerMove() {
  thinking.abort();
  if (!game.isComputerTurn) return;

  thinking = new AbortController();
  const { signal } = thinking;
  try {
    // The pause gives the player time to see their own move
    const [move] = await Promise.all([pickMove(toSave(game), signal), pause(500)]);
    if (!signal.aborted) play(move);
  } catch (error) {
    // Stopped by an undo or a new game, so the move is no longer wanted
    if (!signal.aborted) throw error;
  }
}

function startGame(settings) {
  game = new Game(settings);
  changed('New game.');
  board.focus();
}

find('new-game').addEventListener('click', async () => {
  const settings = await askNewGame(game.settings);
  if (settings) startGame(settings);
});

find('play-again').addEventListener('click', () => startGame(game.settings));

find('undo').addEventListener('click', () => {
  if (game.undo().length) changed('Move taken back.');
});

turnBoard.checked = loadPreference('turn-board', 'on') === 'on';
turnBoard.addEventListener('change', () => {
  savePreference('turn-board', turnBoard.checked ? 'on' : 'off');
  show();
});

setUpTheme(find('theme'), (theme) => board3d?.applyTheme(theme));

setUpSound(find('sound'), (isOn) => sounds.setMuted(!isOn));

// In the capture phase, so the sound is ready before the tap does anything else
document.addEventListener('click', () => sounds.unlock(), { capture: true });

find('camera').addEventListener('click', ({ target }) => board3d?.look(target.value));

// When the page is a Claude artifact, "hot" hands the game over to the new
// version of the page. Anywhere else the game comes from storage.
function start(handoff) {
  game = fromSave(handoff?.game) ?? loadGame() ?? new Game();
  hot?.snapshot(() => ({ game: toSave(game) }));
  show();
  load3d();
  computerMove();
}

const hot = globalThis.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data);
