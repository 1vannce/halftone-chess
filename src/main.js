// Starts the game and connects the rules, the board, the menus and saving.

import { createBoard } from './board2d/board.js';
import { Game } from './game/game.js';
import { fromSave, loadGame, saveGame, toSave } from './game/save.js';
import { askNewGame, askPromotion } from './ui/dialogs.js';
import { updatePanel } from './ui/panel.js';
import { loadPreference, savePreference } from './ui/preferences.js';
import { setUpTheme } from './ui/theme.js';
import { moveWords, statusWords } from './ui/words.js';

const find = (id) => document.getElementById(id);
const turnBoard = find('turn-board');

let game;
let thinking = new AbortController();

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const announce = (text) => {
  find('announcer').textContent = text;
};

const board = createBoard(find('board'), { onMove: playerMove, announce });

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
  updatePanel(game, { flipped });
}

// Call after anything that changes the game
function changed(news) {
  saveGame(game);
  show();
  const { title, detail } = statusWords(game);
  announce(`${news} ${title}. ${detail}`);
  computerMove();
}

function play(move) {
  changed(moveWords(game.move(move)));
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

// Stand-in until the real computer opponent exists: a random legal move
async function pickMove(save) {
  const moves = fromSave(save).legalMoves();
  return moves[Math.floor(Math.random() * moves.length)];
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

setUpTheme(find('theme'));

// When the page is a Claude artifact, "hot" hands the game over to the new
// version of the page. Anywhere else the game comes from storage.
function start(handoff) {
  game = fromSave(handoff?.game) ?? loadGame() ?? new Game();
  hot?.snapshot(() => ({ game: toSave(game) }));
  show();
  computerMove();
}

const hot = globalThis.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data);
