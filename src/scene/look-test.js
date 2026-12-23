// The test scene: checks the look and the speed before the real game uses them.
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
import { createBoard, squarePosition } from './board.js';
import { createCamera } from './camera.js';
import { createFpsMeter } from './fps-meter.js';
import { createSky, halftone, setDotSize } from './halftone.js';
import { createIsland } from './island.js';
import { createPieces } from './pieces.js';
import { themes } from './themes.js';

const FONTS =
  'https://fonts.googleapis.com/css2?family=Geist:wght@400;500&family=Geist+Mono:wght@500&display=swap';

const DETAIL = {
  high: { maxPixelRatio: 2, shadowSize: 1024 },
  low: { maxPixelRatio: 1, shadowSize: 512 },
};

const SETUP = [
  ['white', 'king', 'e1'],
  ['white', 'queen', 'd3'],
  ['white', 'pawn', 'e4'],
  ['white', 'pawn', 'f2'],
  ['white', 'pawn', 'c4'],
  ['black', 'king', 'e8'],
  ['black', 'queen', 'f6'],
  ['black', 'knight', 'c6'],
  ['black', 'pawn', 'e5'],
  ['black', 'pawn', 'd5'],
  ['black', 'pawn', 'g7'],
];

const canvas = document.querySelector('#scene');
const themeButton = document.querySelector('#theme');
const detailButton = document.querySelector('#detail');
const againButton = document.querySelector('#again');
const fpsText = document.querySelector('#fps');
const checkText = document.querySelector('#check');
const infoText = document.querySelector('#info');
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Added from here, not in the HTML, so a slow font server cannot hold up the scene.
function loadFonts() {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = FONTS;
  document.head.append(link);
}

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

function start() {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;

  const scene = new Scene();
  scene.environment = createReflections(renderer);

  const light = new DirectionalLight('#ffffff', Math.PI);
  light.position.set(-7, 12, 5);
  light.castShadow = true;
  light.shadow.radius = 2.5;
  light.shadow.normalBias = 0.04;
  Object.assign(light.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 2, far: 26 });
  scene.add(light);

  const sky = createSky();
  const island = createIsland();
  const board = createBoard();
  const pieces = createPieces();
  scene.add(sky, island.object, board.object, pieces.object);

  // Everyone faces the first camera view, so the faces can be judged.
  for (const [side, kind, square] of SETUP) {
    const position = squarePosition(square);
    pieces.add(side, kind, position, kind === 'knight' ? 0.7 : -position.x * 0.05);
  }
  const jumper = pieces.add('white', 'knight', squarePosition('g1'), -0.7);
  const jumpFrom = squarePosition('g1');
  const jumpTo = squarePosition('f3');

  const orbit = createCamera(canvas);
  const meter = createFpsMeter();
  let themeName = 'night';
  let detailName = 'high';

  function resize() {
    const { maxPixelRatio, shadowSize } = DETAIL[detailName];
    const pixelRatio = Math.min(devicePixelRatio, maxPixelRatio);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(innerWidth, innerHeight, false);
    setDotSize(pixelRatio);
    orbit.resize(innerWidth, innerHeight);
    if (light.shadow.mapSize.x !== shadowSize) {
      light.shadow.mapSize.set(shadowSize, shadowSize);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
  }

  function applyTheme() {
    const theme = themes[themeName];
    document.body.dataset.theme = themeName;
    themeButton.textContent = themeName === 'night' ? '☀︎ Day' : '☾ Night';
    halftone.ink.value = theme.ink;
    sky.material.uniforms.sky.value.set(theme.sky);
    sky.material.uniforms.skyDots.value.set(theme.skyDots);
    sky.material.uniforms.glow.value = theme.glow;
    for (const part of [island, board, pieces]) part.applyTheme(theme);
  }

  // The knight hops back and forth with a little squash and stretch.
  function hop(time) {
    const beat = time % 4;
    const back = beat >= 2;
    const progress = Math.min((beat % 2) / 0.7, 1);
    const along = back ? 1 - progress : progress;
    const height = Math.sin(progress * Math.PI);
    const landing = Math.max(0, (beat % 2) - 0.7);
    const squash = 0.2 * Math.exp(-landing * 9) * Math.cos(landing * 22) * (progress === 1 ? 1 : 0);
    const stretch = 1 + 0.16 * height - squash;
    jumper.position.set(
      jumpFrom.x + (jumpTo.x - jumpFrom.x) * along,
      height * 1.1,
      jumpFrom.z + (jumpTo.z - jumpFrom.z) * along,
    );
    jumper.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
  }

  function showSpeed() {
    const { current, average, lowest, secondsLeft, done, passed } = meter.result();
    const numbers = `lowest ${Math.round(lowest)}, average ${Math.round(average)}`;
    fpsText.textContent = Math.round(current);
    if (done) checkText.textContent = `${passed ? 'Passed' : 'Too slow'}: ${numbers}`;
    else checkText.textContent = `Checking, ${secondsLeft}s left: ${numbers}`;
    againButton.hidden = !done;
    const { calls, triangles } = renderer.info.render;
    infoText.textContent = `${canvas.width} x ${canvas.height}, ${calls} draws, ${Math.round(triangles / 1000)}k triangles`;
  }

  themeButton.addEventListener('click', () => {
    themeName = themeName === 'night' ? 'day' : 'night';
    applyTheme();
  });
  detailButton.addEventListener('click', () => {
    detailName = detailName === 'high' ? 'low' : 'high';
    detailButton.textContent = `Detail: ${detailName}`;
    resize();
    meter.restart();
  });
  againButton.addEventListener('click', () => {
    meter.restart();
    showSpeed();
  });
  document.addEventListener('visibilitychange', () => meter.skipGap());
  addEventListener('resize', resize);

  resize();
  applyTheme();

  let nextReport = 0;
  renderer.setAnimationLoop((now) => {
    const time = calmMotion.matches ? 0 : now / 1000;
    halftone.time.value = time;
    island.update(time);
    hop(time);
    orbit.update(Math.sin(time * 0.35) * 0.3);
    renderer.render(scene, orbit.camera);

    meter.frame(now);
    if (now >= nextReport) {
      showSpeed();
      nextReport = now + 500;
    }
  });
}

loadFonts();
try {
  start();
} catch (error) {
  console.error(error);
  document.querySelector('#no-3d').hidden = false;
  document.querySelector('#panel').hidden = true;
}
