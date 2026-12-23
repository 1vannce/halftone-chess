// The board: a thick rounded slab with 64 soft-edged tiles.
import {
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
} from '../../vendor/three/three.module.js';
import { roundedBlock } from './geometry.js';
import { halftoneMaterial } from './halftone.js';

// The center of a square such as "e4". White sits at positive z.
export function squarePosition(square) {
  const file = square.charCodeAt(0) - 'a'.charCodeAt(0);
  const rank = Number(square[1]) - 1;
  return { x: file - 3.5, z: 3.5 - rank };
}

export function createBoard() {
  const board = new Group();
  const materials = {
    slab: halftoneMaterial(),
    lightTile: halftoneMaterial(),
    darkTile: halftoneMaterial(),
  };

  const slab = new Mesh(roundedBlock(9, 0.8, 0.45, 0.12), materials.slab);
  slab.position.y = -0.06;
  slab.castShadow = true;
  slab.receiveShadow = true;
  board.add(slab);

  const tile = roundedBlock(0.95, 0.16, 0.12, 0.03);
  const light = new InstancedMesh(tile, materials.lightTile, 32);
  const dark = new InstancedMesh(tile, materials.darkTile, 32);
  const place = new Matrix4();
  let lightCount = 0;
  let darkCount = 0;
  for (let file = 0; file < 8; file += 1) {
    for (let rank = 0; rank < 8; rank += 1) {
      place.makeTranslation(file - 3.5, 0, 3.5 - rank);
      // a1 is dark
      if ((file + rank) % 2 === 0) dark.setMatrixAt(darkCount++, place);
      else light.setMatrixAt(lightCount++, place);
    }
  }
  light.receiveShadow = true;
  dark.receiveShadow = true;
  board.add(light, dark);

  function applyTheme(theme) {
    for (const [name, material] of Object.entries(materials)) material.color.set(theme[name]);
  }

  return { object: board, applyTheme };
}
