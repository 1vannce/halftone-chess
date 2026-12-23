// The flat board: 64 buttons in a grid. Tap a piece, then a square.
// It shows the game and reports the move the player picked. It never plays it.

import { PIECE_NAMES, pieceSvg } from './pieces.js';

const FILES = 'abcdefgh';
const ARROWS = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 };

const colorName = (color) => (color === 'w' ? 'white' : 'black');

// The square at a place on screen, counted from the top left
function squareAt(index, flipped) {
  const place = flipped ? 63 - index : index;
  return FILES[place % 8] + (8 - Math.floor(place / 8));
}

// onMove(from, to) is called for legal moves only. announce(text) is for
// screen readers.
export function createBoard(element, { onMove, announce }) {
  let game;
  let flipped = false;
  let locked = true;
  let selected = null;
  // The one square that the Tab key stops at. Arrow keys move it.
  let active = 'e2';

  const { cells, coordinates } = build(element);

  // Call after every change. A locked board ignores taps, but can still be
  // explored with the keyboard.
  function update(state) {
    ({ game, flipped, locked } = state);
    selected = null;
    draw();
  }

  function draw() {
    // On a turned board the same square is a different button
    const hadFocus = cells.includes(document.activeElement);
    const pieces = new Map(game.pieces.map((piece) => [piece.square, piece]));
    const targets = new Map(movesFrom(selected).map((move) => [move.to, move]));
    const lastMove = game.moves.at(-1);

    cells.forEach((cell, index) => {
      const square = squareAt(index, flipped);
      const piece = pieces.get(square);
      const target = targets.get(square);
      const inCheck = game.inCheck && piece?.type === 'k' && piece.color === game.turn;

      const label = [square];
      if (piece) label.push(`${colorName(piece.color)} ${PIECE_NAMES[piece.type]}`);
      if (inCheck) label.push('in check');
      if (target) label.push(target.captured ? 'can capture' : 'can move here');

      cell.dataset.square = square;
      cell.innerHTML = piece ? pieceSvg(piece.type, piece.color) : '';
      cell.tabIndex = square === active ? 0 : -1;
      cell.setAttribute('aria-label', label.join(', '));
      cell.setAttribute('aria-selected', square === selected);
      cell.classList.toggle('can-move', Boolean(target && !target.captured));
      cell.classList.toggle('can-capture', Boolean(target?.captured));
      cell.classList.toggle('last-move', square === lastMove?.from || square === lastMove?.to);
      cell.classList.toggle('in-check', inCheck);
    });

    coordinates.forEach(({ rank, file }, index) => {
      rank.textContent = squareAt(index * 8, flipped)[1];
      file.textContent = squareAt(index, flipped)[0];
    });

    if (hadFocus) focusActive();
  }

  function focusActive() {
    cells.find((cell) => cell.dataset.square === active).focus();
  }

  function movesFrom(square) {
    return square && !locked ? game.legalMoves(square) : [];
  }

  function select(square) {
    selected = square;
    draw();
    if (!square) return;

    const { color, type } = game.pieces.find((piece) => piece.square === square);
    const targets = [...new Set(movesFrom(square).map((move) => move.to))];
    announce(
      `${colorName(color)} ${PIECE_NAMES[type]} on ${square} selected. ${
        targets.length ? `It can move to ${targets.join(', ')}.` : 'It has no legal moves.'
      }`,
    );
  }

  function choose(square) {
    active = square;
    if (movesFrom(selected).some((move) => move.to === square)) {
      const from = selected;
      select(null);
      onMove(from, square);
      return;
    }
    const piece = game.pieces.find((item) => item.square === square);
    const isOwn = !locked && piece?.color === game.turn;
    select(isOwn && square !== selected ? square : null);
  }

  element.addEventListener('click', ({ target }) => {
    const cell = target.closest('[data-square]');
    if (cell) choose(cell.dataset.square);
  });

  element.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && selected) select(null);

    // Alt, Ctrl and Cmd with an arrow belong to the browser, such as Back
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = ARROWS[event.key];
    const index = cells.indexOf(document.activeElement);
    if (!step || index < 0) return;
    event.preventDefault();
    const next = index + step;
    const leavesRow = Math.abs(step) === 1 && Math.floor(next / 8) !== Math.floor(index / 8);
    if (!cells[next] || leavesRow) return;
    cells[index].tabIndex = -1;
    active = cells[next].dataset.square;
    cells[next].tabIndex = 0;
    cells[next].focus();
  });

  return { update, focus: focusActive };
}

// Makes the empty grid, with one rank and one file label for each row
function build(element) {
  const grid = document.createElement('div');
  grid.className = 'grid';
  grid.setAttribute('role', 'grid');
  grid.setAttribute('aria-label', 'Chess board. Use the arrow keys to move around and Enter to choose.');

  const cells = [];
  const coordinates = [];
  const ranks = document.createElement('div');
  const files = document.createElement('div');
  ranks.className = 'ranks';
  files.className = 'files';

  for (let row = 0; row < 8; row += 1) {
    const line = document.createElement('div');
    line.setAttribute('role', 'row');
    for (let column = 0; column < 8; column += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.setAttribute('role', 'gridcell');
      cell.className = (row + column) % 2 === 0 ? 'light' : 'dark';
      cells.push(cell);
      line.append(cell);
    }
    grid.append(line);

    const rank = document.createElement('span');
    const file = document.createElement('span');
    ranks.append(rank);
    files.append(file);
    coordinates.push({ rank, file });
  }
  for (const labels of [ranks, files]) labels.setAttribute('aria-hidden', 'true');

  element.replaceChildren(ranks, grid, files);
  return { cells, coordinates };
}
