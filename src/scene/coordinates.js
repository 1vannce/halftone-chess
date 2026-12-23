// The letters and numbers on the edge of the board. Both players get their own
// set, the right way up for them.
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
} from '../../vendor/three/three.module.js';

const LABELS = 'abcdefgh12345678';
const CELL = 64; // pixels for each label in the texture
const SIZE = 0.36; // board squares
const EDGE = 4.19; // how far from the middle of the board

// Draws all labels next to each other on one picture
function drawLabels(canvas) {
  const pen = canvas.getContext('2d');
  pen.clearRect(0, 0, canvas.width, canvas.height);
  pen.font = '500 52px "Geist Mono", ui-monospace, monospace';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = '#fff';
  [...LABELS].forEach((label, i) => pen.fillText(label, (i + 0.5) * CELL, CELL / 2));
}

// One flat tile for each label, joined into one shape
function labelShape() {
  const positions = [];
  const uvs = [];
  // "way" is 1 for White's set and -1 for Black's, which is turned halfway round
  const add = (label, x, z, way) => {
    const left = LABELS.indexOf(label) / LABELS.length;
    const right = left + 1 / LABELS.length;
    const half = (SIZE / 2) * way;
    const corners = [
      [x - half, z + half, left, 0],
      [x + half, z + half, right, 0],
      [x + half, z - half, right, 1],
      [x - half, z - half, left, 1],
    ];
    for (const corner of [0, 1, 2, 0, 2, 3]) {
      const [cornerX, cornerZ, u, v] = corners[corner];
      positions.push(cornerX, 0, cornerZ);
      uvs.push(u, v);
    }
  };
  for (let i = 0; i < 8; i += 1) {
    for (const way of [1, -1]) {
      add(LABELS[i], i - 3.5, EDGE * way, way);
      add(LABELS[8 + i], -EDGE * way, 3.5 - i, way);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  shape.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  return shape;
}

export function createCoordinates() {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * LABELS.length;
  canvas.height = CELL;
  drawLabels(canvas);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 4;

  // The font may arrive after the board. Without it, the first drawing stays.
  document.fonts.load('500 52px "Geist Mono"').then(
    () => {
      drawLabels(canvas);
      texture.needsUpdate = true;
    },
    () => {},
  );

  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  return {
    object: new Mesh(labelShape(), material),
    applyTheme: (theme) => material.color.set(theme.coordinates),
  };
}
