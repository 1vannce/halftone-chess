// An orbit camera: drag to turn, pinch or scroll to zoom, tap to choose.
import { MathUtils, PerspectiveCamera } from '../../vendor/three/three.module.js';

const LIMITS = { minTilt: 0.05, maxTilt: 1.35, minZoom: 0.6, maxZoom: 1.5 };
const START = { tilt: 0.86, zoom: 1 };
const BOARD_REACH = 4.7; // from the middle to an edge, in board squares
// A finger that moves less than this is a tap, in CSS pixels
const TAP_DISTANCE = 8;
const SPEED = 5;

const CIRCLE = Math.PI * 2;
const { clamp } = MathUtils;

// reach: how far from the middle everything must be in view, in board squares
// onTap(x, y): gets a place on the element, in CSS pixels
export function createCamera(element, { reach = BOARD_REACH, onTap } = {}) {
  const camera = new PerspectiveCamera(32, 1, 5, 90);
  const slope = Math.tan(MathUtils.degToRad(camera.fov / 2));
  // Where the camera is. "side" is where the player sits, which dragging leaves alone.
  const view = { side: 0, turn: 0, ...START };
  const goal = { ...view }; // where it is going
  const fingers = new Map();
  let size = { width: 1, height: 1 };
  let frame = { x: 0, y: 0, width: 1, height: 1 };
  let touched = false;
  let tapStart = null;

  function fingerGap() {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // Dragging and zooming follow the finger at once
  function move({ turn = 0, tilt = 0, zoom = 1 }) {
    touched = true;
    goal.turn = view.turn + turn;
    goal.tilt = clamp(view.tilt + tilt, LIMITS.minTilt, LIMITS.maxTilt);
    goal.zoom = clamp(view.zoom * zoom, LIMITS.minZoom, LIMITS.maxZoom);
    Object.assign(view, goal, { side: view.side });
  }

  element.addEventListener('pointerdown', (event) => {
    if (fingers.size === 2 || event.button !== 0) return;
    element.setPointerCapture(event.pointerId);
    const finger = { x: event.clientX, y: event.clientY };
    fingers.set(event.pointerId, finger);
    tapStart = fingers.size === 1 ? { ...finger } : null;
  });

  element.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    const gapBefore = fingers.size === 2 ? fingerGap() : 0;
    const moveX = event.clientX - finger.x;
    const moveY = event.clientY - finger.y;
    finger.x = event.clientX;
    finger.y = event.clientY;

    // A finger is never quite still, so the camera waits until it is a real drag
    if (tapStart && Math.hypot(finger.x - tapStart.x, finger.y - tapStart.y) < TAP_DISTANCE) return;
    tapStart = null;

    if (fingers.size === 2) move({ zoom: gapBefore / Math.max(fingerGap(), 1) });
    else move({ turn: -moveX * 0.006, tilt: -moveY * 0.005 });
  });

  for (const type of ['pointerup', 'pointercancel']) {
    element.addEventListener(type, (event) => {
      if (!fingers.delete(event.pointerId)) return;
      if (tapStart && type === 'pointerup') {
        const { left, top } = element.getBoundingClientRect();
        onTap?.(tapStart.x - left, tapStart.y - top);
      }
      tapStart = null;
    });
  }

  element.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      move({ zoom: Math.exp(event.deltaY * 0.001) });
    },
    { passive: false },
  );

  // How far away the camera must be, before zooming, to fit the near edge of the
  // board in the frame. The rest is further away, so it looks smaller and fits too.
  function fitDistance(tilt) {
    const height = reach * Math.cos(tilt) + 0.6 * Math.sin(tilt);
    const fromEdge = 2 * scale() * Math.max(reach / frame.width, height / frame.height);
    return fromEdge + reach * Math.sin(tilt);
  }

  // CSS pixels for each square, seen from a distance of one square
  const scale = () => size.height / 2 / slope;

  // CSS pixels for each square in the middle of the board, before zooming
  const squareSize = () => scale() / fitDistance(START.tilt);

  // "frame" is the part of the element where the board should sit.
  function resize(newSize, newFrame = { x: 0, y: 0, ...newSize }) {
    size = newSize;
    frame = newFrame;
    const { width, height } = size;
    camera.aspect = width / height;
    // Moves the middle of the picture to the middle of the frame
    camera.setViewOffset(
      width,
      height,
      width / 2 - (frame.x + frame.width / 2),
      height / 2 - (frame.y + frame.height / 2),
      width,
      height,
    );
  }

  // A full circle more or less is the same place, so take the nearest one
  const nearest = (angle, from) => angle + CIRCLE * Math.round((from - angle) / CIRCLE);

  // The player sits at White's side, or at Black's when flipped. The camera only
  // turns when that changes, so it stays where the player dragged it.
  let isFlipped = false;
  function sitAt(flipped, { jump = false } = {}) {
    if (flipped === isFlipped) return;
    isFlipped = flipped;
    goal.side = nearest(flipped ? Math.PI : 0, view.side);
    goal.turn = nearest(goal.side, view.turn);
    if (jump) Object.assign(view, goal);
  }

  // 'side' turns back to the player, 'top' looks down, 'reset' undoes everything
  function show(name) {
    goal.turn = nearest(goal.side, view.turn);
    if (name === 'top') goal.tilt = LIMITS.minTilt;
    if (name === 'reset') Object.assign(goal, START);
  }

  // "seconds" is the time since the last update, or Infinity to skip the motion.
  // "sway" is a small extra turn, used until someone moves the camera.
  function update(seconds, sway = 0) {
    const part = 1 - Math.exp(-SPEED * seconds);
    for (const name of Object.keys(goal)) {
      const left = goal[name] - view[name];
      view[name] = Math.abs(left) < 0.0005 ? goal[name] : view[name] + left * part;
    }

    const turn = view.turn + (touched ? 0 : sway);
    const distance = fitDistance(view.tilt) * view.zoom;
    camera.position.set(
      Math.sin(turn) * Math.sin(view.tilt) * distance,
      Math.cos(view.tilt) * distance,
      Math.cos(turn) * Math.sin(view.tilt) * distance,
    );
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    return { side: view.side, turn, tilt: view.tilt };
  }

  return { camera, resize, squareSize, sitAt, show, update };
}
