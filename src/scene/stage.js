// The world around the pieces: light, sky, island and board.
import {
  BackSide,
  BoxGeometry,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
} from '../../vendor/three/three.module.js';
import { createBoard } from './board.js';
import { createBurst } from './burst.js';
import { createSky, halftone, setDotSize } from './halftone.js';
import { createIsland } from './island.js';
import { createPieces } from './pieces.js';
import { themes } from './themes.js';

const SHADOW_SIZE = 1024; // pixels on each side of the shadow picture

// Soft white panels in a dark room. The vinyl pieces reflect them.
function createReflections(renderer) {
  const room = new Scene();
  const panel = new BoxGeometry(1, 1, 1);
  const add = (gray, size, position) => {
    const material = new MeshBasicMaterial({ side: BackSide });
    material.color.setScalar(gray);
    const mesh = new Mesh(panel, material);
    mesh.scale.set(...size);
    mesh.position.set(...position);
    room.add(mesh);
  };
  add(0.35, [20, 20, 20], [0, 0, 0]);
  add(9, [6, 0.2, 3], [-3, 8, 3]);
  add(5, [0.2, 6, 4], [8, 3, 2]);
  add(4, [0.2, 4, 6], [-8, 3, -3]);

  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02);
  generator.dispose();
  return texture;
}

// Throws when the browser cannot start 3D. "orbit" comes from createCamera().
export function createStage(canvas, orbit) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;

  const scene = new Scene();
  scene.environment = createReflections(renderer);

  const light = new DirectionalLight('#ffffff', Math.PI);
  light.position.set(-7, 12, 5);
  light.castShadow = true;
  light.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  light.shadow.radius = 2.5;
  light.shadow.normalBias = 0.04;
  Object.assign(light.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 2, far: 26 });
  scene.add(light);

  const sky = createSky();
  const island = createIsland();
  const board = createBoard();
  const pieces = createPieces();
  const burst = createBurst();
  scene.add(sky.object, island.object, board.object, pieces.object, burst.object);

  function applyTheme(name) {
    const theme = themes[name];
    halftone.ink.value = theme.ink;
    for (const part of [sky, island, board, pieces]) part.applyTheme(theme);
  }

  // Sizes are in CSS pixels. "frame" is the part of the canvas for the board.
  // The rest is the quality, see quality.js. A new shadow size needs new shadows.
  function resize(size, { frame, maxPixelRatio = 2, shadowSize = SHADOW_SIZE, dots = true } = {}) {
    halftone.dots.value = dots;
    const pixelRatio = Math.min(devicePixelRatio, maxPixelRatio);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(size.width, size.height, false);
    orbit.resize(size, frame);

    const squareSize = orbit.squareSize();
    const { x, y, width, height } = frame ?? { x: 0, y: 0, ...size };
    const center = { x: x + width / 2, y: size.height - (y + height / 2) };
    setDotSize(squareSize);
    sky.resize({ center, squareSize, pixelRatio });

    if (light.shadow.mapSize.x !== shadowSize) {
      light.shadow.mapSize.set(shadowSize, shadowSize);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
  }

  // "time" moves the clouds and the water, in seconds
  function render(time, view) {
    halftone.time.value = time;
    island.update(time);
    sky.follow(view);
    renderer.render(scene, orbit.camera);
  }

  // The browser drops the reflections when it takes the graphics away for a while
  function restore() {
    scene.environment = createReflections(renderer);
  }

  return { renderer, scene, light, board, pieces, burst, applyTheme, resize, render, restore };
}
