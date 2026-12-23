// The 3D board. It draws the game and passes taps on to the flat board.
// The flat board stays on the page, out of sight. It knows what is selected and
// serves the keyboard and screen readers, so both boards always agree.
import { Plane, Raycaster, Vector2, Vector3 } from '../../vendor/three/three.module.js';
import { PIECE_NAMES } from '../board2d/pieces.js';
import { squareAt, squarePosition } from './board.js';
import { createCamera } from './camera.js';
import { ON_TOP, createMarks } from './marks.js';
import { createStage } from './stage.js';

const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Which cells of the flat board get which mark
const MARKS = {
  'last-move': '.last-move',
  'in-check': '.in-check',
  selected: '[aria-selected="true"]',
  'can-move': '.can-move',
  'can-capture': '.can-capture:has(.piece)',
  'en-passant': '.can-capture:not(:has(.piece))',
  focus: ':focus-visible',
};

// flatBoard: the element of the flat board. It also marks the place on the page
// where the board goes. Throws when the browser cannot start 3D.
// onLost and onRestored: the browser took the graphics away, or gave them back.
export function createBoard3d(flatBoard, { onLost, onRestored }) {
  const canvas = document.createElement('canvas');
  canvas.id = 'scene';
  canvas.setAttribute('aria-hidden', 'true');

  const orbit = createCamera(canvas, { onTap });
  const stage = createStage(canvas, orbit);
  const marks = createMarks();
  stage.scene.add(marks.object);
  // Only the pieces move, so shadows are drawn again only when they do
  stage.renderer.shadowMap.autoUpdate = false;
  let shadowsChanged = true;

  let facing = 0; // the side that the pieces look at
  let marksChanged = true;
  let started = false;
  let movesShown = 0;

  // With reduced motion nothing moves by itself, so a picture is drawn only
  // after a change. Without it, every frame is drawn.
  let pictureChanged = true;
  const redraw = () => {
    pictureChanged = true;
  };

  function drawPieces(game) {
    // The others watch a piece that has just moved. After a load, an undo or a
    // new game they look at nobody.
    const { moves } = game;
    const movedTo = started && moves.length > movesShown && moves.at(-1).to;
    movesShown = moves.length;
    let moved = null;
    stage.pieces.object.clear();
    for (const { square, type, color } of game.pieces) {
      const side = color === 'w' ? 'white' : 'black';
      const piece = stage.pieces.add(side, PIECE_NAMES[type], squarePosition(square));
      piece.userData = { square, type };
      if (square === movedTo) moved = piece;
    }
    stage.pieces.watch(moved);
    turnPieces();
    redraw();
  }

  // All faces look at the player, and turn along when the player changes
  function turnPieces() {
    for (const piece of stage.pieces.object.children) {
      // A knight is easier to know from the side
      piece.rotation.y = facing + (piece.userData.type === 'n' ? 0.7 : 0);
    }
    shadowsChanged = true;
  }

  function drawMarks() {
    const squares = {};
    for (const [kind, selector] of Object.entries(MARKS)) {
      squares[kind] = [...flatBoard.querySelectorAll(selector)].flatMap(
        (cell) => cell.dataset.square ?? [],
      );
    }
    marks.show(squares);
  }

  // Call after every change to the game, once the flat board is up to date.
  // "flipped" means the player sits at Black's side.
  function update({ game, flipped }) {
    orbit.sitAt(flipped, { jump: !started });
    drawPieces(game);
  }

  const raycaster = new Raycaster();
  const tiles = new Plane(new Vector3(0, 1, 0), 0);

  const cellOf = (square) => flatBoard.querySelector(`[data-square="${square}"]`);

  // The piece or the tile under a finger. The mark of an empty square comes
  // first, because it also shows on top of a piece that stands in front of it.
  function squareUnder(x, y) {
    const place = new Vector2((x / canvas.clientWidth) * 2 - 1, 1 - (y / canvas.clientHeight) * 2);
    raycaster.setFromCamera(place, orbit.camera);
    const point = raycaster.ray.intersectPlane(tiles, new Vector3());
    const tile = point && squareAt(point);
    if (tile) {
      const middle = squarePosition(tile);
      const distance = Math.hypot(point.x - middle.x, point.z - middle.z);
      for (const [kind, size] of Object.entries(ON_TOP)) {
        if (distance < size && cellOf(tile).matches(MARKS[kind])) return tile;
      }
    }
    const [hit] = raycaster.intersectObject(stage.pieces.object);
    return hit ? hit.object.parent.userData.square : tile;
  }

  function onTap(x, y) {
    const square = squareUnder(x, y);
    if (!square) return;
    const cell = cellOf(square);
    cell.focus({ preventScroll: true });
    cell.click();
  }

  function resize() {
    const { width, height, left, top } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const place = flatBoard.getBoundingClientRect();
    const frame = {
      x: place.left - left,
      y: place.top - top,
      width: place.width,
      height: place.height,
    };
    stage.resize({ width, height }, { frame });
    redraw();
    draw();
  }

  let lastFrame = 0;
  let wasCalm = false;
  function draw(now = lastFrame) {
    const calm = calmMotion.matches;
    // Draw once more when motion is switched off, so nothing stops halfway
    if (calm && wasCalm && !pictureChanged) return;
    wasCalm = calm;
    pictureChanged = false;
    if (marksChanged) drawMarks();
    marksChanged = false;
    // A long gap, such as a hidden tab, counts as one slow frame
    const seconds = calm ? Infinity : Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    const view = orbit.update(seconds);
    if (view.side !== facing) {
      facing = view.side;
      turnPieces();
    }
    // Three.js makes a new shadowMap after the graphics were lost, so ask for it here
    if (shadowsChanged) stage.renderer.shadowMap.needsUpdate = true;
    shadowsChanged = false;
    const time = calm ? 0 : now / 1000;
    stage.pieces.update(time);
    stage.render(time, view);
  }

  const marksChange = () => {
    marksChanged = true;
    redraw();
  };
  new MutationObserver(marksChange).observe(flatBoard, { attributes: true, subtree: true });
  for (const type of ['focusin', 'focusout', 'keydown']) {
    flatBoard.addEventListener(type, marksChange);
  }

  for (const type of ['pointermove', 'wheel']) canvas.addEventListener(type, redraw);
  document.fonts.addEventListener('loadingdone', redraw);

  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', () => {
    stage.restore();
    shadowsChanged = true;
    redraw();
    onRestored();
  });

  function start() {
    started = true;
    document.body.prepend(canvas);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    observer.observe(flatBoard);
    stage.renderer.setAnimationLoop(draw);
  }

  function applyTheme(theme) {
    stage.applyTheme(theme);
    redraw();
  }

  // For the camera buttons: 'side', 'top' or 'reset'
  function look(name) {
    orbit.show(name);
    redraw();
  }

  return { start, update, applyTheme, look };
}
