import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { squareAt, squarePosition } from '../src/scene/board.js';
import { createCamera } from '../src/scene/camera.js';
import { grassShape, rockShape } from '../src/scene/island.js';
import { themes } from '../src/scene/themes.js';
import { Color } from '../vendor/three/three.module.js';

const colorsOf = (theme) => Object.entries(theme).filter(([, value]) => typeof value === 'string');

// WCAG contrast, from 1 (the same) to 21 (black on white)
function contrast(first, second) {
  const [dark, light] = [first, second]
    .map((color) => new Color(color).g)
    .sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

test('both themes set the same values, all in grays', () => {
  assert.deepEqual(Object.keys(themes.night), Object.keys(themes.day));
  for (const theme of Object.values(themes)) {
    for (const [name, value] of colorsOf(theme)) {
      const channels = [1, 3, 5].map((start) => parseInt(value.slice(start, start + 2), 16));
      const spread = Math.max(...channels) - Math.min(...channels);
      assert.ok(spread <= 8, `${name} ${value} is not gray`);
    }
  }
});

test('the two sides are far apart in both themes', () => {
  for (const theme of Object.values(themes)) {
    assert.ok(contrast(theme.whitePiece, theme.blackPiece) > 7);
    assert.ok(contrast(theme.whitePiece, theme.whiteEyes) > 7);
    assert.ok(contrast(theme.blackPiece, theme.blackEyes) > 7);
  }
});

test('white pieces stand out from the tiles, and the sky stays quiet', () => {
  for (const theme of Object.values(themes)) {
    // The white pieces shine, so on screen they are close to this color
    assert.ok(contrast('#f0f0ee', theme.lightTile) > 1.6);
    assert.ok(contrast(theme.lightTile, theme.darkTile) > 2);
    assert.ok(contrast(theme.sky, theme.skyDots) < 1.25);
  }
});

test('gray text can be read on the see-through panels, whatever is behind them', () => {
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const share = Number(css.match(/#record \{[^}]*var\(--background\) (\d+)%/)[1]) / 100;
  const colors = [/^body \{([^}]*)/m, /^body\[data-theme='day'\] \{([^}]*)/m].map(
    (rule) => css.match(rule)[1],
  );
  for (const rules of colors) {
    const level = (name) => parseInt(rules.match(new RegExp(`--${name}: #(\\w\\w)`))[1], 16);
    const gray = (value) => `rgb(${[value, value, value].map(Math.round)})`;
    // A white cloud or a black piece
    for (const behind of [0, 255]) {
      const panel = gray(level('background') * share + behind * (1 - share));
      const contrastOf = (name) => contrast(gray(level(name)), panel);
      assert.ok(contrastOf('quiet') >= 4.5, `text ${contrastOf('quiet')}`);
      assert.ok(contrastOf('control-line') >= 3, `switch ${contrastOf('control-line')}`);
    }
  }
});

test('the flat board and the page use the same grays as the scene', () => {
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const [night, day] = [/^body \{([^}]*)/m, /^body\[data-theme='day'\] \{([^}]*)/m].map(
    (rule) => css.match(rule)[1],
  );
  const names = {
    background: 'sky',
    'void-dots': 'skyDots',
    slab: 'slab',
    'slab-text': 'coordinates',
    'light-tile': 'lightTile',
    'dark-tile': 'darkTile',
  };
  for (const [colors, theme] of [[night, themes.night], [day, themes.day]]) {
    for (const [name, value] of Object.entries(names)) {
      const [, color] = colors.match(new RegExp(`--${name}: (#\\w+);`));
      assert.equal(new Color(color).getHexString(), new Color(theme[value]).getHexString(), name);
    }
  }
});

test('squares sit where a player expects them', () => {
  assert.deepEqual(squarePosition('a1'), { x: -3.5, z: 3.5 });
  assert.deepEqual(squarePosition('h8'), { x: 3.5, z: -3.5 });
});

test('a point on the board belongs to one square', () => {
  for (const square of ['a1', 'e4', 'h8']) assert.equal(squareAt(squarePosition(square)), square);
  assert.equal(squareAt({ x: 0.1, z: 0.9 }), 'e4');
  assert.equal(squareAt({ x: 4.1, z: 0 }), null);
  assert.equal(squareAt({ x: 0, z: -4.1 }), null);
});

test('the camera stays where it was dragged until the player changes sides', () => {
  const element = Object.assign(new EventTarget(), { setPointerCapture() {} });
  const point = (type, clientX) =>
    element.dispatchEvent(
      Object.assign(new Event(type), { pointerId: 1, button: 0, clientX, clientY: 0 }),
    );
  const orbit = createCamera(element);
  point('pointerdown', 0);
  point('pointermove', 100);
  point('pointerup', 100);
  const { turn } = orbit.update(Infinity);
  assert.notEqual(turn, 0);

  orbit.sitAt(false);
  assert.equal(orbit.update(Infinity).turn, turn);
  orbit.sitAt(true);
  assert.equal(Math.abs(orbit.update(Infinity).turn), Math.PI);
});

test('island shapes have valid points', () => {
  for (const shape of [grassShape(), rockShape()]) {
    assert.ok(shape.attributes.position.array.every(Number.isFinite));
  }
});

test('the grass faces up, not inside out', () => {
  const { position, normal } = grassShape().attributes;
  for (let i = 0; i < position.count; i += 1) {
    if (Math.hypot(position.getX(i), position.getZ(i)) < 5) assert.ok(normal.getY(i) > 0.9);
  }
});
