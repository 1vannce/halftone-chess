// The big word when a game ends: "Checkmate" or "Draw". It goes away by itself, or
// at the next tap or key. It never catches a tap, so everything under it still works.
// Screen readers already hear the result, and the status panel keeps showing it.

import { statusWords } from './words.js';

const SHOW_TIME = 3200; // ms, the same as the animation in css/style.css

let isOver = true; // so a finished game that was just loaded shows no word
let isHeld = false;
let waiting = null; // the words, while the 3D board still plays the ending
let remove = () => {};

// The 3D board calls this when the last move is played, so the word can wait until
// the pieces are still. Then it calls releaseEnding(), or dropEnding() after an undo.
export function holdEnding() {
  isHeld = true;
}

export function dropEnding() {
  isHeld = false;
  waiting = null;
}

export function releaseEnding() {
  isHeld = false;
  if (waiting) show(waiting);
  waiting = null;
}

// Call after every change to the game, once the 3D board is up to date
export function updateEnding(game) {
  const wasOver = isOver;
  isOver = Boolean(game.result);
  document.body.dataset.result = game.result?.reason ?? '';
  if (!isOver) {
    waiting = null;
    remove();
  } else if (!wasOver) {
    const words = statusWords(game);
    if (isHeld) waiting = words;
    else show(words);
  }
}

function show({ title, detail }) {
  remove();
  const ending = document.createElement('div');
  ending.id = 'ending';
  ending.setAttribute('aria-hidden', 'true');
  // Two halves, so the word can take two lines on a phone
  const word =
    title === 'Checkmate' ? '<span>Check</span><span>mate</span>' : `<span>${title}</span>`;
  ending.innerHTML = `<p class="word">${word}</p><p class="detail">${detail}</p>`;
  document.body.append(ending);

  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  const timer = setTimeout(() => remove(), SHOW_TIME);
  document.addEventListener('pointerdown', () => remove(), options);
  // The key of the last move may still be held down
  document.addEventListener('keydown', ({ repeat }) => repeat || remove(), options);
  remove = () => {
    clearTimeout(timer);
    listeners.abort();
    ending.remove();
    remove = () => {};
  };
}
