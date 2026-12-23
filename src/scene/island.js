// The floating island: grass, rock, trees, clouds and a small waterfall.
import {
  CapsuleGeometry,
  ConeGeometry,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  Vector2,
} from '../../vendor/three/three.module.js';
import { ball, merge } from './geometry.js';
import { halftoneMaterial, waterMaterial } from './halftone.js';
import { puff } from './puffs.js';
import { waterShape } from './water.js';

const GROUND = -0.5;
const STREAM_ANGLE = 1.77;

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

// Low hills around the board. The middle stays flat, and so does the stream.
function hills(angle, distance) {
  const outside = MathUtils.smoothstep(distance, 5.3, 6.3);
  const roll = Math.sin(angle * 4 + 0.6) * 0.5 + Math.sin(angle * 7 + 2) * 0.3;
  const awayFromStream = MathUtils.smoothstep(Math.abs(angle - STREAM_ANGLE), 0.2, 0.5);
  return 0.16 * roll * outside * awayFromStream;
}

// The height of the grass at a place on top of the island
function groundAt(x, z) {
  const angle = Math.atan2(z, x);
  return GROUND + hills(angle, Math.hypot(x, z) / shore(angle));
}

// Outlines run from the bottom up, or the shapes come out inside out.
export function grassShape(sides = 96) {
  const outline = [
    [6.2, GROUND - 1.2],
    [6.9, GROUND - 1.25],
    [7.3, GROUND - 1.05],
    [7.4, GROUND - 0.65],
    [7.2, GROUND - 0.28],
    [6.7, GROUND - 0.06],
    [6.2, GROUND],
    [5.7, GROUND],
    [5.2, GROUND],
    [0, GROUND],
  ].map(([radius, height]) => new Vector2(radius, height));

  return bend(new LatheGeometry(outline, sides), (angle, distance, height) => {
    // The lower lip hangs in rounded drips.
    const lip = Math.max(0, GROUND - 0.5 - height);
    const drip = Math.abs(Math.sin(angle * 9 + Math.sin(angle * 4))) * lip * 0.8;
    return { distance: distance * shore(angle), height: height - drip + hills(angle, distance) };
  });
}

export function rockShape(sides = 26) {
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

  return bend(new LatheGeometry(outline, sides), (angle, distance, height) => {
    const rough = 0.1 * Math.sin(angle * 7 + height * 2) + 0.07 * Math.sin(angle * 11 - height * 3);
    // Smoother near the top, so the rock never sticks out from under the grass
    const smooth = 1 - 0.75 * MathUtils.smoothstep(height, -3.1, -1.3);
    return {
      distance: distance * shore(angle) * (1 + rough * smooth),
      height: height + 0.25 * Math.sin(angle * 5 + distance) * smooth,
    };
  });
}

function ballTree(x, z, size, base = groundAt(x, z) - 0.05) {
  return {
    trunk: new CapsuleGeometry(0.1 * size, 0.7 * size, 3, 10).translate(x, base + 0.4 * size, z),
    leaves: puff(
      [
        [0, 1.35, 0, 0.62],
        [0.42, 1.05, 0.2, 0.36],
        [-0.42, 1.1, 0.16, 0.3],
        [0.05, 1.02, -0.38, 0.32],
      ].map(([right, up, front, radius]) => [
        x + right * size,
        base + up * size,
        z + front * size,
        radius * size,
      ]),
      18,
    ),
  };
}

function bush(x, z, size) {
  const base = groundAt(x, z);
  return puff(
    [
      [0, 0.35, 0, 1],
      [0.95, 0.15, 0.25, 0.65],
      [-0.7, 0.1, 0.35, 0.55],
    ].map(([right, up, front, radius]) => [
      x + right * size,
      base + up * size,
      z + front * size,
      radius * size,
    ]),
    14,
  );
}

// Three blades of grass
function tuft(x, z, size = 1) {
  return merge(
    [-0.4, 0, 0.4].map((lean, i) =>
      new ConeGeometry(0.035 * size, (i === 1 ? 0.3 : 0.22) * size, 5)
        .translate(0, 0.1 * size, 0)
        .rotateZ(lean)
        .translate(x - lean * 0.12 * size, groundAt(x, z), z),
    ),
  );
}

function stone(x, z, size, base = groundAt(x, z)) {
  return ball(size, 0, 0, 0, 8)
    .scale(1.2, 0.7, 1)
    .rotateY(x * 5 + z * 3)
    .translate(x, base + size * 0.2, z);
}

// A small piece of land that floats on its own, with one tree
function islet(x, y, z, size) {
  const place = (shape) => shape.translate(0, -GROUND, 0).scale(size, size, size).translate(x, y, z);
  return {
    grass: place(grassShape(40)),
    rock: place(rockShape(14)),
    ...ballTree(x - size, z, size * 5.5, y - 0.05),
  };
}

// Several overlapping balls, flat enough to read as one puffy cloud.
function cloudShape(size) {
  return puff(
    [
      [0, 0, 0, 1],
      [1.05, -0.18, 0.1, 0.74],
      [-1.1, -0.2, 0, 0.7],
      [0.5, 0.32, -0.25, 0.7],
      [-0.55, 0.22, 0.28, 0.66],
      [1.75, -0.36, 0, 0.44],
      [-1.75, -0.38, 0.1, 0.42],
    ].map((numbers) => numbers.map((number) => number * size)),
    24,
  );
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

  // Far enough out to miss the shadow picture, which would cut their shadows off
  const islets = [
    islet(-5, -2, -12.5, 0.17),
    islet(9.8, -2.6, -11.2, 0.15),
    islet(11.6, -3.4, 5, 0.17),
    islet(-12.4, -2.4, -4, 0.21),
  ];

  // Small and close to the edge, or they hide pieces when the camera is low.
  // Bigger trees grow on the islets, which float lower and further away.
  const trees = [
    ballTree(-6.6, -2.6, 0.46),
    ballTree(-6.55, -1.7, 0.4),
    ballTree(-5.8, -4, 0.36),
    ballTree(6.3, -2.4, 0.5),
    ballTree(6.75, 1.3, 0.54),
    ballTree(6.7, 0.3, 0.4),
    ballTree(-2.7, -6.2, 0.46),
    ballTree(-1.8, -6.45, 0.36),
    ballTree(3.1, -5.9, 0.42),
    ...islets,
  ];

  const bushes = [
    [3.2, 5.7, 0.32],
    [-4.2, 5.1, 0.28],
    [-5.7, 1.6, 0.34],
    [0.8, -5.9, 0.3],
    [5.5, 3.6, 0.26],
  ].map((place) => bush(...place));

  const tufts = [
    [1.2, 5.6],
    [1.6, 6.2],
    [4.3, 5],
    [-3.1, 5.9],
    [-5.3, 3.4],
    [-6.4, 0.4],
    [5.4, 0.5],
    [-4.4, -4.9],
    [-0.3, -5.7],
    [3.9, -5.1],
  ].map((place) => tuft(...place));

  // Around the pond, along the stream, and a few on their own
  const stones = [
    [-2.2, 5.1, 0.13],
    [-2.13, 5.62, 0.17],
    [-1.78, 5.98, 0.12],
    [-0.32, 5.75, 0.16],
    [-0.62, 6.02, 0.1],
    [-0.2, 5.2, 0.12],
    [-1.86, 6.42, 0.14],
    [-0.78, 6.45, 0.12],
    [2.3, 6.1, 0.12],
    [5, -3.9, 0.18],
    [-5.1, -4.4, 0.16],
    [-6.3, 2.5, 0.14],
  ].map((place) => stone(...place));

  // Joined by material, so the whole island takes four drawings
  add(merge([grassShape(), ...islets.map((islet) => islet.grass)]), materials.grass);
  add(merge([rockShape(), ...islets.map((islet) => islet.rock)]), materials.rock);
  add(merge([...trees.map((tree) => tree.trunk), ...stones]), materials.trunk);
  add(merge([...trees.map((tree) => tree.leaves), ...bushes, ...tufts]), materials.leaves);

  const water = waterMaterial();
  add(waterShape(GROUND), water, { cast: false, receive: false });

  // Each cloud drifts around its own spot and fades into dots at the bottom.
  const clouds = [
    { x: -9.6, y: -0.7, z: -7.4, size: 1.15 },
    { x: 8.2, y: -1.4, z: -2.4, size: 1.0 },
    { x: 2.6, y: -0.2, z: -12, size: 1.25 },
    { x: 5.4, y: -3.4, z: 6.2, size: 0.8 },
    { x: -6.6, y: -3.6, z: 5.2, size: 0.95 },
  ].map(({ x, y, z, size }, i) => {
    const material = halftoneMaterial({ fade: [size * -0.95, size * 0.15] });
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
