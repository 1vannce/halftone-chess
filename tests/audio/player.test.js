import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createPlayer } from '../../src/audio/player.js';

// Stand-ins for the parts of the browser's audio that the player and sounds use
const AUDIO = ['AudioContext', 'GainNode', 'OscillatorNode'];
let contexts;
let notes;
let isBlocked;

const param = () => ({
  setValueAtTime() {},
  linearRampToValueAtTime() {},
  exponentialRampToValueAtTime() {},
});

beforeEach(() => {
  contexts = [];
  notes = 0;
  isBlocked = false;
  globalThis.AudioContext = class {
    state = 'suspended';
    currentTime = 0;
    constructor() {
      contexts.push(this);
    }
    async resume() {
      if (isBlocked) throw new Error('Blocked');
      this.state = 'running';
    }
  };
  globalThis.GainNode = class {
    gain = param();
    connect = (next) => next;
  };
  globalThis.OscillatorNode = class {
    frequency = param();
    connect = (next) => next;
    start = () => (notes += 1);
    stop() {}
  };
});

afterEach(() => {
  for (const name of AUDIO) delete globalThis[name];
});

test('makes no sound and creates nothing before the first tap', () => {
  const player = createPlayer();
  player.play(['check']);
  assert.equal(contexts.length, 0);

  player.unlock();
  player.play(['check']);
  assert.equal(notes, 2);
});

test('wakes up again on the next tap after the phone paused it', () => {
  const player = createPlayer();
  player.unlock();
  contexts[0].state = 'interrupted';
  player.play(['check']);
  assert.equal(notes, 0);

  player.unlock();
  player.play(['check']);
  assert.equal(notes, 2);
  assert.equal(contexts.length, 1);
});

test('stays silent while muted, and unmuting is enough to hear it', () => {
  const player = createPlayer({ muted: true });
  player.unlock();
  player.play(['check']);
  assert.equal(contexts.length, 0);

  player.setMuted(false);
  player.play(['check']);
  assert.equal(notes, 2);

  player.setMuted(true);
  player.play(['check']);
  assert.equal(notes, 2);
});

test('does nothing when audio is missing, fails to start or is blocked', async () => {
  const useIt = async () => {
    const player = createPlayer();
    player.unlock();
    player.play(['move', 'checkmate']);
    player.setMuted(true);
    player.setMuted(false);
    // An unhandled rejection here would fail the test
    await new Promise((resolve) => setTimeout(resolve));
  };

  isBlocked = true;
  await useIt();
  globalThis.AudioContext = class {
    constructor() {
      throw new Error('No audio device');
    }
  };
  await useIt();
  delete globalThis.AudioContext;
  await useIt();
  assert.equal(notes, 0);
});
