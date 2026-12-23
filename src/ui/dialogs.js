// The new game menu and the promotion picker.
// The buttons are handled by script, because an embedded page may not be
// allowed to submit forms.

import { PIECE_NAMES, pieceSvg } from '../board2d/pieces.js';

const find = (id) => document.getElementById(id);

// Opens a dialog and waits. Gives what "choose" returned, or null when the
// player cancels or presses Escape.
function ask(dialog, choose) {
  return new Promise((resolve) => {
    let answer = null;
    dialog.onclick = ({ target }) => {
      const button = target.closest('button');
      if (!button) return;
      if (!button.matches('.cancel')) answer = choose(button);
      dialog.close();
    };
    dialog.addEventListener('close', () => resolve(answer), { once: true });
    dialog.showModal();
  });
}

// Starts from the settings of the current game, so starting right away is a restart
export function askNewGame(settings) {
  const dialog = find('new-game-dialog');
  const names = ['mode', 'playerColor', 'level'];
  const chosen = (name) => dialog.querySelector(`[name=${name}]:checked`).value;
  const showComputerChoices = () => {
    for (const group of dialog.querySelectorAll('.computer-only')) {
      group.hidden = chosen('mode') !== 'computer';
    }
  };

  for (const name of names) {
    dialog.querySelector(`[name=${name}][value=${settings[name]}]`).checked = true;
  }
  showComputerChoices();
  dialog.onchange = showComputerChoices;

  return ask(dialog, () => Object.fromEntries(names.map((name) => [name, chosen(name)])));
}

// Gives q, r, b or n
export function askPromotion(color) {
  const dialog = find('promotion-dialog');
  dialog.querySelector('.pieces').innerHTML = ['q', 'r', 'b', 'n']
    .map((type) => `<button type="button" value="${type}">${pieceSvg(type, color)}${PIECE_NAMES[type]}</button>`)
    .join('');
  return ask(dialog, (button) => button.value);
}
