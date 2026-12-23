// Soft shapes made of overlapping balls: clouds, treetops and bushes.
import { BufferAttribute, BufferGeometry } from '../../vendor/three/three.module.js';
import { ball } from './geometry.js';

const SOFTNESS = 0.12; // how far shade flows from ball to ball, in ball sizes

// balls: a list of [x, y, z, radius]. The shade flows over the creases between
// them, and the parts that sit inside another ball are left out.
export function puff(balls, detail = 20) {
  const positions = [];
  const normals = [];

  for (const [x, y, z, radius] of balls) {
    const others = balls.filter((other) => other[0] !== x || other[1] !== y || other[2] !== z);
    const shape = ball(radius, x, y, z, detail).toNonIndexed().attributes.position.array;
    for (let i = 0; i < shape.length; i += 9) {
      const corners = [0, 3, 6].map((j) => shape.slice(i + j, i + j + 3));
      if (others.some((other) => corners.every((corner) => depth(corner, other) < 0))) continue;
      for (const corner of corners) {
        positions.push(...corner);
        normals.push(...softNormal(corner, balls));
      }
    }
  }

  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  shape.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  return shape;
}

// How far a point is from the skin of a ball. Below zero is inside.
function depth(point, [x, y, z, radius]) {
  return Math.hypot(point[0] - x, point[1] - y, point[2] - z) - radius;
}

// Near a crease, a point faces halfway between the balls on both sides
function softNormal(point, balls) {
  const normal = [0, 0, 0];
  for (const other of balls) {
    const [x, y, z, radius] = other;
    const weight = Math.exp(-Math.max(depth(point, other), 0) / (radius * SOFTNESS)) / radius;
    normal[0] += (point[0] - x) * weight;
    normal[1] += (point[1] - y) * weight;
    normal[2] += (point[2] - z) * weight;
  }
  const length = Math.hypot(...normal);
  return normal.map((value) => value / length);
}
