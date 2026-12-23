// Small helpers for building shapes.
import {
  BufferAttribute,
  BufferGeometry,
  ExtrudeGeometry,
  Shape,
  SphereGeometry,
} from '../../vendor/three/three.module.js';

// Joins shapes into one, so they are drawn in a single call.
export function merge(geometries) {
  const parts = geometries.map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry));
  const merged = new BufferGeometry();
  for (const name of ['position', 'normal']) {
    const total = parts.reduce((sum, part) => sum + part.attributes[name].array.length, 0);
    const values = new Float32Array(total);
    let offset = 0;
    for (const part of parts) {
      values.set(part.attributes[name].array, offset);
      offset += part.attributes[name].array.length;
    }
    merged.setAttribute(name, new BufferAttribute(values, 3));
  }
  return merged;
}

export function ball(radius, x, y, z, detail = 20) {
  return new SphereGeometry(radius, detail, Math.ceil(detail * 0.7)).translate(x, y, z);
}

// A square block with round corners and soft edges. Its top sits at y = 0.
export function roundedBlock(size, height, corner, bevel) {
  const half = size / 2 - bevel;
  const shape = new Shape();
  shape.moveTo(-half + corner, -half);
  shape.lineTo(half - corner, -half);
  shape.quadraticCurveTo(half, -half, half, -half + corner);
  shape.lineTo(half, half - corner);
  shape.quadraticCurveTo(half, half, half - corner, half);
  shape.lineTo(-half + corner, half);
  shape.quadraticCurveTo(-half, half, -half, half - corner);
  shape.lineTo(-half, -half + corner);
  shape.quadraticCurveTo(-half, -half, -half + corner, -half);

  return new ExtrudeGeometry(shape, {
    depth: height - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 5,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, bevel - height, 0);
}
