// The moves of the intro: the camera swings in to the player while the pieces
// drop onto the board. The words and the ways to skip are in src/ui/intro.js.
import { MathUtils, Vector3 } from '../../vendor/three/three.module.js';

export const INTRO_TIME = 2; // seconds

const FIRST_DROP = 0.35;
const LAST_DROP = 1.3;
const FALL_TIME = 0.35;
const FALL_HEIGHT = 6; // in board squares
const START = { turn: -1.1, distance: 1.45 }; // where the camera comes from
const UP = new Vector3(0, 1, 0);
const { clamp } = MathUtils;

// Where a piece is on its way down, at a time in seconds. They drop one after
// another, from the left of the board to the right.
export function dropAt(time, { x, z }) {
  const order = (x + 3.5 + (z + 3.5) / 7) / 8; // from 0 to 1
  const falling = (time - FIRST_DROP - order * (LAST_DROP - FIRST_DROP)) / FALL_TIME;
  if (falling <= 0) return { visible: false, height: FALL_HEIGHT, stretch: 1 };
  if (falling < 1) return { visible: true, height: FALL_HEIGHT * (1 - falling ** 2), stretch: 1.15 };
  // A squash that wobbles out, and is gone when the intro ends
  const landed = (falling - 1) * FALL_TIME;
  const calm = clamp((INTRO_TIME - time) / 0.2, 0, 1);
  const squash = 0.22 * Math.exp(-landed * 9) * Math.cos(landed * 22) * calm;
  return { visible: true, height: 0, stretch: 1 - squash };
}

// How far the camera still is from the player's view, at a time in seconds
export function swingAt(time) {
  const left = (1 - clamp(time / INTRO_TIME, 0, 1)) ** 3;
  return { turn: START.turn * left, distance: 1 + (START.distance - 1) * left };
}

export function dropPieces(pieces, time) {
  for (const piece of pieces) {
    const { visible, height, stretch } = dropAt(time, piece.position);
    const width = 1 / Math.sqrt(stretch);
    piece.visible = visible;
    piece.position.y = height;
    piece.scale.set(width, stretch, width);
  }
}

// Call after the normal camera update. "view" is what that update returned.
// Gives the view that the sky needs.
export function swingCamera(camera, view, time) {
  const { turn, distance } = swingAt(time);
  camera.position.multiplyScalar(distance).applyAxisAngle(UP, turn);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return { ...view, turn: view.turn + turn };
}
