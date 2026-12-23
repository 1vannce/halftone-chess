// The shapes of the pieces: short and chubby, each with its own sign on top, so
// a player can tell them apart from above. The front is positive z.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  LatheGeometry,
  SplineCurve,
  Vector2,
} from '../../vendor/three/three.module.js';
import { ball } from './geometry.js';

const CIRCLE = Math.PI * 2;

// Spins an outline of [radius, height] points into a round body.
function turned(outline, detail = 20) {
  const curve = new SplineCurve(outline.map(([radius, height]) => new Vector2(radius, height)));
  // The curve can dip just below zero near the middle, so keep it at zero or above.
  const points = curve.getPoints(detail).map((point) => new Vector2(Math.max(point.x, 0), point.y));
  return new LatheGeometry(points, 26);
}

// A bar with round ends that lies flat along x
const bar = (thickness, length) =>
  new CapsuleGeometry(thickness, length, 3, 10).rotateZ(Math.PI / 2);

// The same shape a few times around the middle
const around = (count, make) =>
  Array.from({ length: count }, (_, i) => make().rotateY(((i + 0.5) / count) * CIRCLE));

// Joins shapes into one, so a piece is drawn in a single call. "accent" says
// which points get the accent color.
function join(plain, accents) {
  const parts = [...plain, ...accents];
  const total = parts.reduce((sum, part) => sum + part.attributes.position.count, 0);
  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const accent = new Float32Array(total);
  const index = [];
  let offset = 0;
  for (const part of parts) {
    position.set(part.attributes.position.array, offset * 3);
    normal.set(part.attributes.normal.array, offset * 3);
    if (accents.includes(part)) accent.fill(1, offset, offset + part.attributes.position.count);
    for (const point of part.index.array) index.push(point + offset);
    offset += part.attributes.position.count;
  }
  const joined = new BufferGeometry();
  joined.setAttribute('position', new BufferAttribute(position, 3));
  joined.setAttribute('normal', new BufferAttribute(normal, 3));
  joined.setAttribute('accent', new BufferAttribute(accent, 1));
  joined.setIndex(index);
  return joined;
}

// Two dots on a round head, measured from the middle of the head, so turning
// them slides them over the face. "spread" is the angle from the front.
function eyes(radius, spread) {
  const dots = [-spread, spread].map((angle) =>
    ball(0.046, 0, 0, 0, 12).scale(1, 1.35, 0.6).translate(0, 0, radius).rotateY(angle),
  );
  return join(dots, []);
}

// plain and accents: the parts of the body
// head: how high the middle of the head is
// eyes: how far they are from the middle of the head, and from each other
// turn and nod: how far the eyes can move before they leave the face, in radians
const shapes = {
  // The smallest piece, with nothing on top
  pawn: () => ({
    plain: [
      turned([[0, 0], [0.27, 0], [0.32, 0.07], [0.28, 0.16], [0.18, 0.27], [0.13, 0.38], [0, 0.42]]),
      ball(0.215, 0, 0.49, 0),
    ],
    accents: [],
    head: 0.49,
    eyes: eyes(0.205, 0.4),
    turn: 1.2,
    nod: 0.3,
  }),

  // A long head with a mane
  knight: () => ({
    plain: [
      turned([[0, 0], [0.31, 0], [0.37, 0.07], [0.33, 0.17], [0.23, 0.25], [0, 0.3]]),
      // neck, head, nose and ears
      ball(0.22, 0, 0, 0).scale(0.8, 1.45, 1.05).rotateX(0.25).translate(0, 0.43, -0.07),
      ball(0.2, 0, 0, 0).scale(0.95, 0.95, 1.1).translate(0, 0.68, 0),
      ball(0.155, 0, 0, 0).scale(0.95, 0.85, 1.35).rotateX(0.3).translate(0, 0.58, 0.24),
      ball(0.06, 0, 0, 0, 12).scale(0.85, 1.7, 0.7).translate(0.12, 0.88, -0.03),
      ball(0.06, 0, 0, 0, 12).scale(0.85, 1.7, 0.7).translate(-0.12, 0.88, -0.03),
    ],
    accents: [
      ball(0.1, 0, 0, 0, 14).scale(0.75, 1, 1).translate(0, 0.84, 0.02),
      ball(0.11, 0, 0, 0, 14).scale(0.75, 1, 1).translate(0, 0.76, -0.14),
      ball(0.11, 0, 0, 0, 14).scale(0.75, 1, 1).translate(0, 0.6, -0.24),
      ball(0.1, 0, 0, 0, 14).scale(0.75, 1, 1).translate(0, 0.44, -0.3),
    ],
    head: 0.7,
    eyes: eyes(0.2, 0.62),
    turn: 0.4,
    nod: 0.2,
  }),

  // A pointed hat with a slanted stripe
  bishop: () => ({
    plain: [
      turned([[0, 0], [0.3, 0], [0.36, 0.07], [0.32, 0.17], [0.2, 0.3], [0.14, 0.42], [0, 0.46]]),
      turned([[0, 0.36], [0.17, 0.4], [0.245, 0.56], [0.2, 0.74], [0.09, 0.87], [0, 0.9]]),
      ball(0.06, 0, 0.93, 0, 12),
    ],
    // The top of the hat again, a bit wider and pressed flat. From above it slants
    // the other way than the knight.
    accents: [
      turned([[0, 0.6], [0.24, 0.62], [0.205, 0.75], [0.115, 0.88], [0, 0.915]])
        .scale(0.4, 1, 1.05)
        .rotateY(-0.8),
    ],
    head: 0.56,
    eyes: eyes(0.235, 0.36),
    turn: 1.2,
    nod: 0.15,
  }),

  // A tower: four blocks around a hollow
  rook: () => ({
    plain: [
      turned([[0, 0], [0.33, 0], [0.38, 0.08], [0.34, 0.18], [0.27, 0.28], [0.265, 0.44], [0.275, 0.55], [0.32, 0.61], [0.32, 0.67], [0, 0.68]]),
      ...around(4, () => new BoxGeometry(0.25, 0.18, 0.13).translate(0, 0.75, 0.25)),
    ],
    accents: [new CylinderGeometry(0.29, 0.29, 0.03, 26).translate(0, 0.685, 0)],
    head: 0.45,
    eyes: eyes(0.262, 0.4),
    turn: 1.2,
    nod: 0,
  }),

  // A crown with six balls around one in the middle
  queen: () => ({
    plain: [
      turned([[0, 0], [0.33, 0], [0.38, 0.08], [0.34, 0.18], [0.22, 0.3], [0.16, 0.44], [0, 0.48]]),
      ball(0.245, 0, 0.58, 0),
      turned([[0, 0.73], [0.17, 0.73], [0.2, 0.78], [0.25, 0.85], [0.22, 0.87], [0, 0.81]]),
      ...around(6, () => ball(0.065, 0, 0.88, 0.24, 12)),
      ball(0.085, 0, 0.88, 0, 14),
    ],
    accents: [new CylinderGeometry(0.175, 0.175, 0.03, 26).translate(0, 0.85, 0)],
    head: 0.58,
    eyes: eyes(0.235, 0.38),
    turn: 1.2,
    nod: 0.2,
  }),

  // A cross with arms on all four sides, so it is a cross from above as well
  king: () => ({
    plain: [
      turned([[0, 0], [0.34, 0], [0.39, 0.08], [0.35, 0.19], [0.24, 0.34], [0.18, 0.5], [0, 0.55]]),
      ball(0.26, 0, 0.66, 0),
      turned([[0, 0.82], [0.18, 0.82], [0.23, 0.9], [0.23, 0.96], [0.18, 0.99], [0, 1]]),
    ],
    accents: [
      new CapsuleGeometry(0.055, 0.2, 3, 10).translate(0, 1.06, 0),
      bar(0.055, 0.3).translate(0, 1.08, 0),
      bar(0.055, 0.3).rotateY(Math.PI / 2).translate(0, 1.08, 0),
    ],
    head: 0.66,
    eyes: eyes(0.25, 0.38),
    turn: 1.2,
    nod: 0.2,
  }),
};

export const pieceKinds = Object.keys(shapes);

export function pieceShape(kind) {
  const { plain, accents, ...face } = shapes[kind]();
  return { body: join(plain, accents), ...face };
}
