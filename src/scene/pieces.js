// Simple pieces: short and chubby, glossy vinyl, with dot eyes.
import {
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SplineCurve,
  TorusGeometry,
  Vector2,
  Color,
} from '../../vendor/three/three.module.js';
import { ball, merge } from './geometry.js';

// Spins an outline of [radius, height] points into a round body.
function turned(outline) {
  const curve = new SplineCurve(outline.map(([radius, height]) => new Vector2(radius, height)));
  // The curve can dip just below zero near the middle, so keep it at zero or above.
  const points = curve.getPoints(26).map((point) => new Vector2(Math.max(point.x, 0), point.y));
  return new LatheGeometry(points, 28);
}

// Two dots on the front of a head. The front is positive z.
function eyes(height, forward, spread = 0.085, size = 0.042) {
  return merge(
    [-spread, spread].map((x) =>
      ball(size, 0, 0, 0, 12).scale(1, 1.35, 0.6).translate(x, height, forward),
    ),
  );
}

const shapes = {
  pawn: () => ({
    body: merge([
      turned([[0, 0], [0.3, 0], [0.35, 0.07], [0.31, 0.17], [0.19, 0.3], [0.14, 0.45], [0, 0.5]]),
      ball(0.23, 0, 0.56, 0),
    ]),
    eyes: eyes(0.59, 0.215),
  }),

  knight: () => ({
    body: merge([
      turned([[0, 0], [0.33, 0], [0.39, 0.07], [0.35, 0.18], [0.24, 0.27], [0, 0.32]]),
      // neck, head, nose, mane and ears
      ball(0.25, 0, 0, 0).scale(0.86, 1.5, 1).rotateX(0.22).translate(0, 0.5, -0.03),
      ball(0.23, 0, 0, 0).scale(0.92, 0.95, 1.1).translate(0, 0.83, 0.07),
      ball(0.17, 0, 0, 0).scale(0.95, 0.85, 1.25).rotateX(0.3).translate(0, 0.75, 0.29),
      ball(0.1, 0, 0.99, -0.09),
      ball(0.1, 0, 0.85, -0.21),
      ball(0.1, 0, 0.68, -0.27),
      ball(0.07, 0, 0, 0, 12).scale(0.8, 1.7, 0.7).translate(0.12, 1.05, 0.02),
      ball(0.07, 0, 0, 0, 12).scale(0.8, 1.7, 0.7).translate(-0.12, 1.05, 0.02),
    ]),
    eyes: eyes(0.92, 0.27, 0.115),
  }),

  bishop: () => ({
    body: merge([
      turned([[0, 0], [0.32, 0], [0.38, 0.07], [0.34, 0.18], [0.21, 0.34], [0.15, 0.52], [0, 0.58]]),
      turned([[0, 0.48], [0.19, 0.53], [0.255, 0.69], [0.2, 0.89], [0.08, 1.03], [0, 1.06]]),
      ball(0.075, 0, 1.09, 0, 14),
    ]),
    eyes: eyes(0.72, 0.235),
  }),

  rook: () => ({
    body: merge([
      turned([[0, 0], [0.35, 0], [0.4, 0.08], [0.36, 0.2], [0.26, 0.32], [0.23, 0.52], [0, 0.56]]),
      new CylinderGeometry(0.3, 0.27, 0.34, 28).translate(0, 0.65, 0),
      // the wall on top, with gaps
      ...[0, 1, 2, 3, 4].map((i) =>
        new BoxGeometry(0.17, 0.17, 0.11).translate(0, 0.88, 0.235).rotateY((i / 5) * Math.PI * 2),
      ),
    ]),
    eyes: eyes(0.68, 0.28, 0.1),
  }),

  queen: () => ({
    body: merge([
      turned([[0, 0], [0.35, 0], [0.41, 0.08], [0.37, 0.2], [0.24, 0.38], [0.18, 0.62], [0, 0.68]]),
      ball(0.27, 0, 0.78, 0),
      new TorusGeometry(0.2, 0.055, 10, 28).rotateX(Math.PI / 2).translate(0, 0.98, 0),
      ...[0, 1, 2, 3, 4, 5].map((i) => {
        const angle = (i / 6) * Math.PI * 2;
        return ball(0.07, Math.sin(angle) * 0.215, 1.07, Math.cos(angle) * 0.215, 12);
      }),
      ball(0.1, 0, 1.08, 0, 14),
    ]),
    eyes: eyes(0.8, 0.255, 0.095),
  }),

  king: () => ({
    body: merge([
      turned([[0, 0], [0.37, 0], [0.43, 0.08], [0.39, 0.21], [0.27, 0.4], [0.2, 0.66], [0, 0.72]]),
      ball(0.29, 0, 0.84, 0),
      new TorusGeometry(0.2, 0.05, 10, 28).rotateX(Math.PI / 2).translate(0, 1.06, 0),
      new CapsuleGeometry(0.055, 0.24, 4, 12).translate(0, 1.26, 0),
      new CapsuleGeometry(0.055, 0.16, 4, 12).rotateZ(Math.PI / 2).translate(0, 1.29, 0),
    ]),
    eyes: eyes(0.87, 0.272, 0.1),
  }),
};

export const pieceKinds = Object.keys(shapes);

export function pieceShape(kind) {
  return shapes[kind]();
}

// Glossy vinyl with a rim of light or shade along the outline.
function vinyl(rimStrength) {
  const rim = { value: new Color() };
  const material = new MeshStandardMaterial({ roughness: 0.24, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rim = rim;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rim;')
      .replace(
        '#include <opaque_fragment>',
        `float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight = mix(outgoingLight, rim, ${rimStrength.toFixed(2)} * smoothstep(0.55, 1.0, edge));
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `vinyl ${rimStrength}`;
  return { material, rim: rim.value };
}

export function createPieces() {
  const pieces = new Group();
  const sides = {
    white: { ...vinyl(0.6), eyes: new MeshBasicMaterial() },
    black: { ...vinyl(0.85), eyes: new MeshBasicMaterial() },
  };
  const built = {};

  function add(side, kind, { x, z }, turn = 0) {
    built[kind] ??= pieceShape(kind);
    const piece = new Group();
    const body = new Mesh(built[kind].body, sides[side].material);
    body.castShadow = true;
    piece.add(body, new Mesh(built[kind].eyes, sides[side].eyes));
    piece.position.set(x, 0, z);
    piece.rotation.y = turn;
    pieces.add(piece);
    return piece;
  }

  function applyTheme(theme) {
    for (const [name, side] of Object.entries(sides)) {
      side.material.color.set(theme[`${name}Piece`]);
      side.material.envMapIntensity = theme.reflections;
      side.rim.set(theme[`${name}Rim`]);
      side.eyes.color.set(theme[`${name}Eyes`]);
    }
  }

  return { object: pieces, add, applyTheme };
}
