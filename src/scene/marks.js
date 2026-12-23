// What the tiles say: legal moves, captures, the last move, check and so on.
// Every mark is black and white, so it shows on any tile.
import {
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
} from '../../vendor/three/three.module.js';
import { squarePosition } from './board.js';
import { merge } from './geometry.js';

const HEIGHT = 0.012; // just above the tiles

const ring = (inner, outer) => new RingGeometry(inner, outer, 40);

// A square outline. Sizes are from the middle to a side.
const frame = (inner, outer) =>
  new RingGeometry(inner * Math.SQRT2, outer * Math.SQRT2, 4, 1, Math.PI / 4);

// Small dots spread over the tile
function dots(radius) {
  const places = [-0.32, -0.16, 0, 0.16, 0.32];
  return merge(
    places.flatMap((x) => places.map((y) => new CircleGeometry(radius, 10).translate(x, y, 0))),
  );
}

// Rays around a king in check
function rays() {
  const count = 12;
  const step = (Math.PI * 2) / count;
  return merge(
    Array.from({ length: count }, (_, i) => new RingGeometry(0.36, 0.47, 4, 1, i * step, step / 2)),
  );
}

const CAPTURE = { black: ring(0.38, 0.49), white: ring(0.4, 0.47) };

// Black is drawn first and white on top of it
const SHAPES = {
  'last-move': { black: dots(0.052), white: dots(0.035) },
  'in-check': { black: ring(0.34, 0.49), white: rays() },
  selected: { black: frame(0.36, 0.46), white: frame(0.38, 0.44) },
  'can-move': { black: new CircleGeometry(0.19, 28), white: new CircleGeometry(0.155, 28) },
  'can-capture': CAPTURE,
  'en-passant': CAPTURE,
  focus: { black: frame(0.44, 0.54), white: frame(0.46, 0.52) },
};

// A piece can hide the empty square behind it, so the marks of empty squares show
// through pieces. The numbers say how far from the middle a tap counts.
export const ON_TOP = { 'can-move': 0.3, 'en-passant': 0.49 };

const markKinds = Object.keys(SHAPES);

export function createMarks() {
  const marks = new Group();
  marks.rotation.x = -Math.PI / 2;
  marks.position.y = HEIGHT;
  const colors = { black: '#0d0d0d', white: '#f4f4f2' };
  const paint = {};
  const paintOnTop = {};
  for (const [name, color] of Object.entries(colors)) {
    paint[name] = new MeshBasicMaterial({ color });
    paintOnTop[name] = new MeshBasicMaterial({ color, depthTest: false });
  }

  // squares: the squares that have each kind of mark, such as { selected: ['e2'] }
  function show(squares) {
    marks.clear();
    markKinds.forEach((kind, layer) => {
      for (const square of squares[kind] ?? []) {
        const { x, z } = squarePosition(square);
        for (const [color, shape] of Object.entries(SHAPES[kind])) {
          const onTop = kind in ON_TOP;
          const mark = new Mesh(shape, (onTop ? paintOnTop : paint)[color]);
          if (onTop) mark.renderOrder = color === 'black' ? 2 : 3;
          const height = layer * 0.002 + (color === 'white' ? 0.001 : 0);
          mark.position.set(x, -z, height);
          mark.userData = { kind, square, height };
          marks.add(mark);
        }
      }
    });
  }

  // The marks go down with their tile
  function sink(square, depth) {
    for (const { position, userData } of marks.children) {
      if (userData.square === square) position.z = userData.height - depth;
    }
  }

  // Makes the rays around a king in check bigger or smaller. 1 is their own size.
  function growCheck(size) {
    for (const { scale, userData } of marks.children) {
      if (userData.kind === 'in-check') scale.set(size, size, 1);
    }
  }

  return { object: marks, show, sink, growCheck };
}
