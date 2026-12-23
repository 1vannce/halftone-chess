// The pond, the stream and the waterfall, as one strip of water.
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Vector3,
} from '../../vendor/three/three.module.js';

const POND = { length: 1.15, halfWidth: 0.95 };
const ACROSS = 8;
const ALONG = 72;

// How wide the water is, by how far it has come: a round pond, a narrow stream,
// then a fall that spreads out
function halfWidth(distance) {
  const fromMiddle = (distance / POND.length) * 2 - 1;
  const pond = POND.halfWidth * Math.sqrt(Math.max(0, 1 - fromMiddle ** 2));
  const stream = distance < POND.length / 2 ? 0 : 0.3 + 0.045 * distance;
  return Math.max(pond, stream);
}

// "ground" is the height of the grass. uv.x runs from bank to bank,
// from 0 to 1. uv.y is the distance from the start, in board squares.
export function waterShape(ground) {
  const path = new CatmullRomCurve3(
    [
      [-1.2, ground + 0.03, 4.78],
      [-1.2, ground + 0.03, 5.4],
      [-1.25, ground + 0.03, 6.1],
      [-1.4, ground - 0.02, 6.75],
      [-1.5, ground - 0.28, 7.15],
      [-1.55, ground - 0.8, 7.36],
      [-1.6, ground - 2.4, 7.5],
      [-1.65, ground - 5.2, 7.6],
    ].map((point) => new Vector3(...point)),
  );
  const length = path.getLength();

  const positions = [];
  const uvs = [];
  const index = [];
  path.getSpacedPoints(ALONG).forEach((point, row) => {
    const distance = (row / ALONG) * length;
    const half = halfWidth(distance);
    for (let column = 0; column <= ACROSS; column += 1) {
      const across = column / ACROSS;
      positions.push(point.x + (across * 2 - 1) * half, point.y, point.z);
      uvs.push(across, distance);
      if (row === ALONG || column === ACROSS) continue;
      const corner = row * (ACROSS + 1) + column;
      const below = corner + ACROSS + 1;
      index.push(corner, below, corner + 1, corner + 1, below, below + 1);
    }
  });

  const strip = new BufferGeometry();
  strip.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  strip.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  strip.setIndex(index);
  return strip;
}
