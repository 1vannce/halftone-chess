// A simple orbit camera: drag to turn, pinch or scroll to zoom.
import { MathUtils, PerspectiveCamera } from '../../vendor/three/three.module.js';

const LIMITS = { minTilt: 0.12, maxTilt: 1.35, minZoom: 0.6, maxZoom: 1.5 };
const TARGET_HEIGHT = -0.6;
// How much of the scene must fit, in board squares.
const FIT_WIDTH = 12.2;
const FIT_HEIGHT = 11.5;

export function createCamera(element) {
  const camera = new PerspectiveCamera(32, 1, 5, 90);
  const view = { turn: 0, tilt: 0.86, zoom: 1, touched: false };
  const fingers = new Map();

  function fingerGap() {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function zoomBy(factor) {
    view.zoom = MathUtils.clamp(view.zoom * factor, LIMITS.minZoom, LIMITS.maxZoom);
  }

  element.addEventListener('pointerdown', (event) => {
    if (fingers.size === 2) return;
    element.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    view.touched = true;
  });

  element.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    const gapBefore = fingers.size === 2 ? fingerGap() : 0;
    const moveX = event.clientX - finger.x;
    const moveY = event.clientY - finger.y;
    finger.x = event.clientX;
    finger.y = event.clientY;

    if (fingers.size === 2) {
      zoomBy(gapBefore / Math.max(fingerGap(), 1));
    } else {
      view.turn -= moveX * 0.006;
      view.tilt = MathUtils.clamp(view.tilt - moveY * 0.005, LIMITS.minTilt, LIMITS.maxTilt);
    }
  });

  for (const type of ['pointerup', 'pointercancel']) {
    element.addEventListener(type, (event) => fingers.delete(event.pointerId));
  }

  element.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      zoomBy(Math.exp(event.deltaY * 0.001));
    },
    { passive: false },
  );

  function resize(width, height) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  // "sway" is a small extra turn, used until someone moves the camera.
  function update(sway) {
    const turn = view.turn + (view.touched ? 0 : sway);
    const slope = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const fit = Math.max(FIT_HEIGHT, FIT_WIDTH / camera.aspect);
    const distance = (fit / 2 / slope) * view.zoom;
    camera.position.set(
      Math.sin(turn) * Math.sin(view.tilt) * distance,
      TARGET_HEIGHT + Math.cos(view.tilt) * distance,
      Math.cos(turn) * Math.sin(view.tilt) * distance,
    );
    camera.lookAt(0, TARGET_HEIGHT, 0);
  }

  return { camera, resize, update };
}
