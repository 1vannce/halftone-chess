import assert from 'node:assert/strict';
import { test } from 'node:test';

import { squarePosition } from '../src/scene/board.js';
import { createCamera } from '../src/scene/camera.js';
import { createIsland, grassShape, rockShape } from '../src/scene/island.js';
import { puff } from '../src/scene/puffs.js';
import { waterShape } from '../src/scene/water.js';
import { Raycaster, Vector3 } from '../vendor/three/three.module.js';

const PHONE = { width: 390, height: 844 };
const PHONE_BOARD = { x: 12, y: 270, width: 366, height: 366 };
const LAPTOP = { width: 1366, height: 768 };
const PIECE_HEIGHT = 1.3;

const pointsOf = ({ attributes: { position } }) =>
  Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i));

// Where the camera is for each view that has a button, from both sides
function* buttonViews() {
  for (const [size, frame] of [[PHONE, PHONE_BOARD], [LAPTOP]]) {
    for (const flipped of [false, true]) {
      for (const view of ['reset', 'top']) {
        const orbit = createCamera(new EventTarget());
        orbit.resize(size, frame);
        orbit.sitAt(flipped);
        orbit.show(view);
        orbit.update(Infinity);
        const name = `${view}, ${size.width} px wide, ${flipped ? 'Black' : 'White'}`;
        yield { name, position: orbit.camera.position };
      }
    }
  }
}

// Dragged as low as it goes and zoomed all the way in or out, from all around
function* lowViews() {
  for (let degrees = 0; degrees < 360; degrees += 15) {
    for (const zoom of ['in', 'out']) {
      const element = Object.assign(new EventTarget(), { setPointerCapture() {} });
      const send = (type, values) => element.dispatchEvent(Object.assign(new Event(type), values));
      const orbit = createCamera(element);
      orbit.resize(PHONE, PHONE_BOARD);
      send('pointerdown', { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
      send('pointermove', { pointerId: 1, clientX: (degrees * Math.PI) / 180 / 0.006, clientY: -999 });
      send('wheel', { deltaY: zoom === 'in' ? -9999 : 9999 });
      orbit.update(Infinity);
      yield { name: `${degrees} degrees, low, zoomed ${zoom}`, position: orbit.camera.position };
    }
  }
}

function assertInView(views, points) {
  const { object: island, update } = createIsland();
  const raycaster = new Raycaster();
  // The clouds drift, so look at a few moments
  for (const time of [0, 15, 30]) {
    update(time);
    island.updateMatrixWorld();
    for (const { name, position } of views()) {
      for (const point of points) {
        const target = new Vector3(...point);
        raycaster.far = position.distanceTo(target);
        raycaster.set(position, target.sub(position).normalize());
        assert.equal(raycaster.intersectObject(island).length, 0, `${point} from ${name}`);
      }
    }
  }
}

test('nothing on the island hides a piece from either player', () => {
  const squares = ['a1', 'd1', 'h1', 'a5', 'h5', 'a8', 'd8', 'h8'].map(squarePosition);
  assertInView(
    buttonViews,
    squares.flatMap(({ x, z }) => [0.1, PIECE_HEIGHT].map((height) => [x, height, z])),
  );
});

test('nothing on the island hides the edge of the board from a low camera', () => {
  // The letters and numbers. They are the first to go, then the pieces behind them
  const edge = 4.19;
  const places = [-3.5, 0.5, 3.5];
  assertInView(lowViews, [
    ...places.flatMap((x) => [-edge, edge].map((z) => [x, 0, z])),
    ...places.flatMap((z) => [-edge, edge].map((x) => [x, 0, z])),
  ]);
});

test('water and puffs have valid points', () => {
  const cloud = puff([
    [0, 0, 0, 1],
    [1, 0, 0, 0.7],
  ]);
  for (const { attributes } of [waterShape(-0.5), cloud]) {
    for (const { array } of Object.values(attributes)) assert.ok(array.every(Number.isFinite));
  }
});

test('puffs leave out what sits inside another ball', () => {
  const points = pointsOf(
    puff([
      [0, 0, 0, 1],
      [0.2, 0, 0, 0.5],
    ]),
  );
  assert.ok(points.length > 0);
  for (const point of points) assert.ok(point.length() > 0.99);
});

test('water stays above the grass until it falls', () => {
  const grass = pointsOf(grassShape());
  const heightNear = (x, z) =>
    Math.max(...grass.filter((p) => Math.hypot(p.x - x, p.z - z) < 0.4).map((p) => p.y));
  for (const point of pointsOf(waterShape(-0.5))) {
    if (point.z < 6.2 && point.z > 5) assert.ok(point.y > heightNear(point.x, point.z));
  }
});

test('the rock stays under the grass', () => {
  // The widest point in each of 24 directions
  const reach = (shape) => {
    const widest = Array(24).fill(0);
    for (const { x, z } of pointsOf(shape)) {
      const direction = Math.floor(((Math.atan2(z, x) / Math.PI + 1) / 2) * 24) % 24;
      widest[direction] = Math.max(widest[direction], Math.hypot(x, z));
    }
    return widest;
  };
  const grass = reach(grassShape());
  reach(rockShape()).forEach((distance, i) => assert.ok(distance < grass[i], `direction ${i}`));
});
