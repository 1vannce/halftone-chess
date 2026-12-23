// The test scene: checks the look and the speed before the real game uses them.
import { squarePosition } from './board.js';
import { createCamera } from './camera.js';
import { createFpsMeter } from './fps-meter.js';
import { createStage } from './stage.js';

const FONTS =
  'https://fonts.googleapis.com/css2?family=Geist:wght@400;500&family=Geist+Mono:wght@500&display=swap';

const DETAIL = {
  high: { maxPixelRatio: 2, shadowSize: 1024 },
  low: { maxPixelRatio: 1, shadowSize: 512 },
};

// In board squares, see the camera
const WHOLE_ISLAND = { width: 12.2, top: 8.2, front: 8.2 };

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

function start() {
  const orbit = createCamera(canvas, { fit: WHOLE_ISLAND });
  const { renderer, pieces, ...stage } = createStage(canvas, orbit);

  // Everyone faces the first camera view, so the faces can be judged.
  for (const [side, kind, square] of SETUP) {
    const position = squarePosition(square);
    pieces.add(side, kind, position, kind === 'knight' ? 0.7 : -position.x * 0.05);
  }
  const jumper = pieces.add('white', 'knight', squarePosition('g1'), -0.7);
  const jumpFrom = squarePosition('g1');
  const jumpTo = squarePosition('f3');

  const meter = createFpsMeter();
  let themeName = 'night';
  let detailName = 'high';

  function resize() {
    stage.resize({ width: innerWidth, height: innerHeight }, DETAIL[detailName]);
  }

  function applyTheme() {
    document.body.dataset.theme = themeName;
    themeButton.textContent = themeName === 'night' ? '☀︎ Day' : '☾ Night';
    stage.applyTheme(themeName);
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
    hop(time);
    stage.render(time, orbit.update(0, Math.sin(time * 0.35) * 0.3));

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
