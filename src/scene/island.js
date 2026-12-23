// The floating island: grass, rock, trees, clouds and a small waterfall.
import {
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Group,
  LatheGeometry,
  Mesh,
  Vector2,
  Vector3,
} from '../../vendor/three/three.module.js';
import { ball, merge } from './geometry.js';
import { halftoneMaterial, waterMaterial } from './halftone.js';

const GROUND = -0.5;

// Moves every point of a round shape, given its angle, distance and height.
function bend(geometry, move) {
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const angle = Math.atan2(z, x);
    const { distance, height } = move(angle, Math.hypot(x, z), y);
    position.setXYZ(i, Math.cos(angle) * distance, height, Math.sin(angle) * distance);
  }
  return geometry;
}

// How far the shore is stretched in each direction, so the island is not a circle.
const shore = (angle) => 1 + 0.035 * Math.sin(angle * 3 + 1) + 0.025 * Math.sin(angle * 5 + 2);

// Outlines run from the bottom up, or the shapes come out inside out.
export function grassShape() {
  const outline = [
    [6.2, GROUND - 1.2],
    [6.9, GROUND - 1.25],
    [7.3, GROUND - 1.05],
    [7.4, GROUND - 0.65],
    [7.2, GROUND - 0.28],
    [6.7, GROUND - 0.06],
    [5.8, GROUND],
    [0, GROUND],
  ].map(([radius, height]) => new Vector2(radius, height));

  return bend(new LatheGeometry(outline, 96), (angle, distance, height) => {
    // The lower lip hangs in rounded drips.
    const lip = Math.max(0, GROUND - 0.5 - height);
    const drip = Math.abs(Math.sin(angle * 9 + Math.sin(angle * 4))) * lip * 0.8;
    return { distance: distance * shore(angle), height: height - drip };
  });
}

export function rockShape() {
  const outline = [
    [0, -7.9],
    [0.7, -7.3],
    [1.7, -6.3],
    [2.7, -5.1],
    [4.1, -4.1],
    [4.9, -3.1],
    [6.1, -2.2],
    [6.6, -1.3],
  ].map(([radius, height]) => new Vector2(radius, height));

  return bend(new LatheGeometry(outline, 26), (angle, distance, height) => ({
    distance:
      distance *
      shore(angle) *
      (1 + 0.1 * Math.sin(angle * 7 + height * 2) + 0.07 * Math.sin(angle * 11 - height * 3)),
    height: height + 0.25 * Math.sin(angle * 5 + distance),
  }));
}

function ballTree(x, z, size) {
  const base = GROUND - 0.05;
  return {
    trunk: new CapsuleGeometry(0.1 * size, 0.7 * size, 3, 10).translate(x, base + 0.4 * size, z),
    leaves: merge([
      ball(0.62 * size, x, base + 1.35 * size, z),
      ball(0.36 * size, x + 0.42 * size, base + 1.05 * size, z + 0.2 * size, 16),
      ball(0.3 * size, x - 0.42 * size, base + 1.1 * size, z + 0.16 * size, 16),
    ]),
  };
}

// Several overlapping balls, flat enough to read as one puffy cloud.
function cloudShape(size) {
  return merge(
    [
      [0, 0, 0, 1],
      [1.05, -0.18, 0.1, 0.74],
      [-1.1, -0.2, 0, 0.7],
      [0.5, 0.32, -0.25, 0.7],
      [-0.55, 0.22, 0.28, 0.66],
      [1.75, -0.36, 0, 0.44],
      [-1.75, -0.38, 0.1, 0.42],
    ].map(([x, y, z, radius]) => ball(radius * size, x * size, y * size, z * size, 24)),
  );
}

// A strip of water along a path. uv.y runs from 0 at the start to 1 at the end.
export function waterShape() {
  const path = new CatmullRomCurve3([
    new Vector3(-1.2, GROUND + 0.03, 5.5),
    new Vector3(-1.2, GROUND + 0.03, 6.1),
    new Vector3(-1.2, GROUND - 0.04, 6.7),
    new Vector3(-1.2, GROUND - 0.3, 7.12),
    new Vector3(-1.2, GROUND - 0.8, 7.32),
    new Vector3(-1.2, GROUND - 2.4, 7.42),
    new Vector3(-1.2, GROUND - 5.0, 7.5),
  ]);
  const steps = 40;
  const positions = [];
  const uvs = [];
  const index = [];
  path.getSpacedPoints(steps).forEach((point, step) => {
    const along = step / steps;
    const halfWidth = 0.42 + along * 0.2;
    positions.push(point.x - halfWidth, point.y, point.z, point.x + halfWidth, point.y, point.z);
    uvs.push(0, along, 1, along);
    if (step < steps) {
      const first = step * 2;
      index.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
    }
  });
  const strip = new BufferGeometry();
  strip.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  strip.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  strip.setIndex(index);
  return strip;
}

export function createIsland() {
  const island = new Group();
  const materials = {
    grass: halftoneMaterial(),
    rock: halftoneMaterial({ flatShading: true }),
    trunk: halftoneMaterial(),
    leaves: halftoneMaterial(),
  };

  function add(geometry, material, { cast = true, receive = true } = {}) {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    island.add(mesh);
    return mesh;
  }

  add(grassShape(), materials.grass);
  add(rockShape(), materials.rock);

  // Tall trees stand beside the board and small ones behind it, so none of them
  // hides a piece from either player.
  const trees = [
    ballTree(-5.75, -2.9, 1.2),
    ballTree(-6.2, -1.1, 0.8),
    ballTree(5.8, -2.6, 1.05),
    ballTree(6.1, 1.4, 1.1),
    ballTree(6.2, -0.4, 0.7),
    ballTree(-2.7, -6.2, 0.65),
    ballTree(-1.7, -6.45, 0.5),
    ballTree(3.3, -6.1, 0.6),
  ];
  add(merge(trees.map((tree) => tree.trunk)), materials.trunk);
  add(merge(trees.map((tree) => tree.leaves)), materials.leaves);

  const bushes = [
    [3.2, 5.7, 0.34],
    [3.75, 5.45, 0.24],
    [-3.9, 5.2, 0.3],
    [-5.7, 1.5, 0.36],
    [-5.8, 2.1, 0.24],
    [0.8, -5.9, 0.32],
    [1.35, -5.8, 0.22],
  ].map(([x, z, radius]) => ball(radius, x, GROUND + radius * 0.35, z, 16));
  add(merge(bushes), materials.leaves);

  const water = waterMaterial();
  const pond = new CircleGeometry(0.62, 32).rotateX(-Math.PI / 2).scale(1.35, 1, 0.8);
  pond.translate(-1.2, GROUND + 0.025, 5.3);
  // Keeps the pond in the calm, solid part of the water pattern.
  const pondUv = pond.attributes.uv;
  for (let i = 0; i < pondUv.count; i += 1) pondUv.setY(i, pondUv.getY(i) * 0.12);
  add(pond, water, { cast: false, receive: false });
  add(waterShape(), water, { cast: false, receive: false });

  // Each cloud drifts around its own spot and fades into dots at the bottom.
  const clouds = [
    { x: -7.6, y: 0.4, z: -4.2, size: 1.15 },
    { x: 8.2, y: -1.4, z: -2.4, size: 1.0 },
    { x: 2.2, y: 1.6, z: -10, size: 1.35 },
    { x: 5.4, y: -3.4, z: 6.2, size: 0.8 },
    { x: -6.6, y: -3.6, z: 5.2, size: 0.95 },
  ].map(({ x, y, z, size }, i) => {
    const material = halftoneMaterial({ fade: [y - size * 0.95, y + size * 0.15] });
    const mesh = add(cloudShape(size), material, { cast: false, receive: false });
    mesh.position.set(x, y, z);
    return { mesh, x, speed: 0.1 + i * 0.02, start: i * 1.7 };
  });

  function applyTheme(theme) {
    for (const [name, material] of Object.entries(materials)) material.color.set(theme[name]);
    for (const { mesh } of clouds) mesh.material.color.set(theme.cloud);
    water.uniforms.water.value.set(theme.water);
    water.uniforms.waterDots.value.set(theme.waterDots);
  }

  function update(time) {
    for (const cloud of clouds) {
      cloud.mesh.position.x = cloud.x + Math.sin(time * cloud.speed + cloud.start) * 0.7;
    }
  }

  return { object: island, applyTheme, update };
}
