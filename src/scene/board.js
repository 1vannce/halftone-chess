// The board: a thick rounded slab with 64 soft-edged tiles.
import {
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
} from '../../vendor/three/three.module.js';
import { createCoordinates } from './coordinates.js';
import { roundedBlock } from './geometry.js';
import { halftoneMaterial } from './halftone.js';

const SLAB_TOP = -0.06;

// The center of a square such as "e4". White sits at positive z.
export function squarePosition(square) {
  const file = square.charCodeAt(0) - 'a'.charCodeAt(0);
  const rank = Number(square[1]) - 1;
  return { x: file - 3.5, z: 3.5 - rank };
}

// The square at a point on the board, or null next to it.
export function squareAt({ x, z }) {
  const file = Math.floor(x + 4);
  const rank = Math.floor(4 - z);
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return String.fromCharCode('a'.charCodeAt(0) + file) + (rank + 1);
}

export function createBoard() {
  const board = new Group();
  const materials = {
    slab: halftoneMaterial(),
    lightTile: halftoneMaterial(),
    darkTile: halftoneMaterial(),
  };

  const slab = new Mesh(roundedBlock(9, 0.8, 0.45, 0.12), materials.slab);
  slab.position.y = SLAB_TOP;
  slab.castShadow = true;
  slab.receiveShadow = true;
  board.add(slab);

  const tile = roundedBlock(0.95, 0.16, 0.12, 0.03);
  const light = new InstancedMesh(tile, materials.lightTile, 32);
  const dark = new InstancedMesh(tile, materials.darkTile, 32);
  const place = new Matrix4();
  const tiles = {};

  // Pushes a tile down by this much. 0 puts it back. The slab is so close under
  // the tile that a dip hardly shows, so the tile also gets smaller.
  function sink(square, depth) {
    const { x, z } = squarePosition(square);
    const { color, index } = tiles[square];
    const size = 1 - 3 * depth;
    color.setMatrixAt(index, place.makeScale(size, 1, size).setPosition(x, -depth, z));
    color.instanceMatrix.needsUpdate = true;
  }

  for (let file = 0; file < 8; file += 1) {
    for (let rank = 0; rank < 8; rank += 1) {
      const square = squareAt({ x: file - 3.5, z: 3.5 - rank });
      // a1 is dark
      const isDark = (file + rank) % 2 === 0;
      // Each row of a color has 4 tiles
      tiles[square] = { color: isDark ? dark : light, index: rank * 4 + Math.floor(file / 2) };
      sink(square, 0);
    }
  }
  light.receiveShadow = true;
  dark.receiveShadow = true;
  board.add(light, dark);

  const coordinates = createCoordinates();
  coordinates.object.position.y = SLAB_TOP + 0.005;
  board.add(coordinates.object);

  function applyTheme(theme) {
    coordinates.applyTheme(theme);
    for (const [name, material] of Object.entries(materials)) material.color.set(theme[name]);
  }

  return { object: board, sink, applyTheme };
}
