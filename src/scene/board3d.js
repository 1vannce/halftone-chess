// The 3D board. It draws the game and passes taps on to the flat board.
// The flat board stays on the page, out of sight. It knows what is selected and
// serves the keyboard and screen readers, so both boards always agree.
import { Plane, Raycaster, Vector2, Vector3 } from '../../vendor/three/three.module.js';
import { PIECE_NAMES } from '../board2d/pieces.js';
import { squareAt, squarePosition } from './board.js';
import { createCamera } from './camera.js';
import { createMarks } from './marks.js';
import { createStage } from './stage.js';

const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Which cells of the flat board get which mark
const MARKS = {
  'last-move': '.last-move',
  'in-check': '.in-check',
  selected: '[aria-selected="true"]',
  'can-move': '.can-move',
  'can-capture': '.can-capture',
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
  // Only the pieces move, so shadows are drawn again only when they do. That
  // takes two frames, because Three.js loses the very first shadow drawing.
  const { shadowMap } = stage.renderer;
  shadowMap.autoUpdate = false;
  let shadowFrames = 2;

  let facing = null; // which way the pieces look: the turn of the player's side
  let marksChanged = true;

  // With reduced motion nothing moves by itself, so a picture is drawn only
  // after a change. Without it, every frame is drawn.
  let framesToDraw = 2;
  const redraw = () => {
    framesToDraw = 2;
  };

  function drawPieces(game) {
    stage.pieces.object.clear();
    for (const { square, type, color } of game.pieces) {
      const kind = PIECE_NAMES[type];
      // A knight is easier to know from the side
      const turn = facing + (kind === 'knight' ? 0.7 : 0);
      const side = color === 'w' ? 'white' : 'black';
      const piece = stage.pieces.add(side, kind, squarePosition(square), turn);
      piece.userData.square = square;
    }
    shadowFrames = 2;
    redraw();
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
    orbit.sitAt(flipped, { jump: facing === null });
    facing = flipped ? Math.PI : 0;
    drawPieces(game);
  }

  const raycaster = new Raycaster();
  const tiles = new Plane(new Vector3(0, 1, 0), 0);

  // The piece or the tile under a finger
  function squareUnder(x, y) {
    const place = new Vector2((x / canvas.clientWidth) * 2 - 1, 1 - (y / canvas.clientHeight) * 2);
    raycaster.setFromCamera(place, orbit.camera);
    const [hit] = raycaster.intersectObject(stage.pieces.object);
    if (hit) return hit.object.parent.userData.square;
    const point = raycaster.ray.intersectPlane(tiles, new Vector3());
    return point && squareAt(point);
  }

  function onTap(x, y) {
    const square = squareUnder(x, y);
    if (!square) return;
    const cell = flatBoard.querySelector(`[data-square="${square}"]`);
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
  function draw(now = lastFrame) {
    const calm = calmMotion.matches;
    if (calm && framesToDraw <= 0) return;
    framesToDraw -= 1;
    if (marksChanged) drawMarks();
    marksChanged = false;
    if (shadowFrames > 0) shadowMap.needsUpdate = true;
    shadowFrames -= 1;
    // A long gap, such as a hidden tab, counts as one slow frame
    const seconds = calm ? Infinity : Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    stage.render(calm ? 0 : now / 1000, orbit.update(seconds));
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
    shadowFrames = 2;
    redraw();
    onRestored();
  });

  function start() {
    document.body.prepend(canvas);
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
