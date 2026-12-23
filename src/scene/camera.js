// An orbit camera: drag to turn, pinch or scroll to zoom, tap to choose.
import { MathUtils, PerspectiveCamera } from '../../vendor/three/three.module.js';

const LIMITS = { minTilt: 0.05, maxTilt: 1.35, minZoom: 0.6, maxZoom: 1.5 };
const START = { tilt: 0.86, zoom: 1 };
// How much must fit around the board, in board squares: from left to right, and
// from top to bottom when seen from above and from the front.
const FIT = { width: 10, top: 10, front: 2.4 };
// A finger that moves less than this is a tap, in CSS pixels
const TAP_DISTANCE = 8;
const SPEED = 5;

const { clamp } = MathUtils;

// onTap(x, y) gets a place on the element, in CSS pixels.
export function createCamera(element, { fit = FIT, onTap } = {}) {
  const camera = new PerspectiveCamera(32, 1, 5, 90);
  const slope = Math.tan(MathUtils.degToRad(camera.fov / 2));
  const view = { turn: 0, ...START }; // where the camera is
  const goal = { ...view }; // where it is going
  const fingers = new Map();
  let size = { width: 1, height: 1 };
  let frame = { x: 0, y: 0, width: 1, height: 1 };
  let side = 0;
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
    Object.assign(view, goal);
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

  // CSS pixels for each square, at the middle of the board and before zooming.
  function squareSize(tilt = START.tilt) {
    const height = fit.top * Math.cos(tilt) + fit.front * Math.sin(tilt);
    return Math.min(frame.width / fit.width, frame.height / height);
  }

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

  // The player sits at White's side, or at Black's when flipped.
  function sitAt(flipped, { jump = false } = {}) {
    side = flipped ? Math.PI : 0;
    turnToSide();
    if (jump) view.turn = goal.turn;
  }

  // Goes the short way round
  function turnToSide() {
    const circle = Math.PI * 2;
    goal.turn = side + circle * Math.round((view.turn - side) / circle);
  }

  // 'side' turns back to the player, 'top' looks down, 'reset' undoes everything
  function show(name) {
    turnToSide();
    if (name === 'top') goal.tilt = LIMITS.minTilt;
    if (name === 'reset') Object.assign(goal, START);
  }

  // "seconds" is the time since the last update, or Infinity to skip the motion.
  // "sway" is a small extra turn, used until someone moves the camera.
  function update(seconds, sway = 0) {
    const part = 1 - Math.exp(-SPEED * seconds);
    for (const name of Object.keys(goal)) view[name] += (goal[name] - view[name]) * part;

    const turn = view.turn + (touched ? 0 : sway);
    const distance = (size.height / 2 / slope / squareSize(view.tilt)) * view.zoom;
    camera.position.set(
      Math.sin(turn) * Math.sin(view.tilt) * distance,
      Math.cos(view.tilt) * distance,
      Math.cos(turn) * Math.sin(view.tilt) * distance,
    );
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    return { turn, tilt: view.tilt };
  }

  return { camera, resize, squareSize, sitAt, show, update };
}
