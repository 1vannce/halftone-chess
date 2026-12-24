// Everything around the board: status, both players, captures and the move list.

import { PIECE_NAMES, pieceSvg } from '../board2d/pieces.js';
import { VERSION } from '../version.js';
import { updateEnding } from './ending.js';
import { playerName, statusWords } from './words.js';

const find = (id) => document.getElementById(id);
const PIECE_ORDER = 'qrbnp';

find('version').textContent = VERSION;

export function updatePanel(game, { flipped }) {
  const { title, detail } = statusWords(game);
  find('status-title').textContent = title;
  find('status-detail').textContent = detail;
  find('status').classList.toggle('check', game.inCheck && !game.result);
  find('play-again').hidden = !game.result;
  // A disabled button would drop keyboard focus, so it only says it is off
  find('undo').setAttribute('aria-disabled', !game.canUndo);
  find('turn-board-row').hidden = game.settings.mode !== 'two-player';

  showPlayer(find('near-player'), flipped ? 'b' : 'w', game);
  showPlayer(find('far-player'), flipped ? 'w' : 'b', game);
  showMoves(game.moves);
  updateEnding(game);
}

// A name, and the pieces that player has captured
function showPlayer(element, color, game) {
  const other = color === 'w' ? 'b' : 'w';
  const captured = game.captured[other].sort(
    (a, b) => PIECE_ORDER.indexOf(a) - PIECE_ORDER.indexOf(b),
  );
  const names = captured.map((type) => PIECE_NAMES[type]).join(', ');

  element.classList.toggle('to-move', !game.result && game.turn === color);
  element.innerHTML = `
    <span class="name">${playerName(color, game.settings)}</span>
    <span class="captured">
      <span class="visually-hidden">${names ? `Captured: ${names}` : 'No captures'}</span>
      ${captured.map((type) => pieceSvg(type, other)).join('')}
    </span>`;
}

function showMoves(moves) {
  const list = find('moves');
  const rows = [];
  for (let i = 0; i < moves.length; i += 2) {
    const row = document.createElement('li');
    for (const move of moves.slice(i, i + 2)) {
      const text = document.createElement('span');
      text.textContent = move.san;
      row.append(text);
    }
    rows.push(row);
  }
  list.replaceChildren(...rows);
  list.scrollTop = list.scrollHeight;
}
