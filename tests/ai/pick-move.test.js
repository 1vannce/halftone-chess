import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';

import { DEFAULT_POSITION } from '../../vendor/chess.js/chess.js';
import { saveOf } from './helpers.js';

const save = saveOf('easy', DEFAULT_POSITION);
const reply = { from: 'e2', to: 'e4', promotion: undefined };

// Node has no Web Worker, so this one stands in and the test answers for it
class FakeWorker {
  static made = [];
  terminated = false;
  received = [];

  constructor() {
    FakeWorker.made.push(this);
  }

  postMessage(message) {
    this.received.push(message);
  }

  terminate() {
    this.terminated = true;
  }
}

let pickMove;
let load = 0;

beforeEach(async () => {
  FakeWorker.made = [];
  globalThis.Worker = FakeWorker;
  // A fresh copy each time, because the module keeps its worker
  ({ pickMove } = await import(`../../src/ai/pick-move.js?${load++}`));
});

afterEach(() => {
  delete globalThis.Worker;
});

describe('pickMove', () => {
  test('sends the save to the worker and returns its move', async () => {
    const picked = pickMove(save);
    const [worker] = FakeWorker.made;
    worker.onmessage({ data: reply });

    assert.deepEqual(await picked, reply);
    assert.deepEqual(worker.received, [save]);
  });

  test('uses the same worker for the next move', async () => {
    for (let i = 0; i < 2; i++) {
      const picked = pickMove(save);
      FakeWorker.made[0].onmessage({ data: reply });
      await picked;
    }

    assert.equal(FakeWorker.made.length, 1);
  });

  test('stops the worker when the signal fires, and starts a new one after', async () => {
    const controller = new AbortController();
    const picked = pickMove(save, controller.signal);
    controller.abort();

    await assert.rejects(picked, { name: 'AbortError' });
    assert.equal(FakeWorker.made[0].terminated, true);

    const next = pickMove(save);
    FakeWorker.made[1].onmessage({ data: reply });
    assert.deepEqual(await next, reply);
  });

  test('does nothing when the signal has already fired', async () => {
    await assert.rejects(pickMove(save, AbortSignal.abort()), { name: 'AbortError' });
    assert.equal(FakeWorker.made.length, 0);
  });

  test('an old signal does not stop a later move', async () => {
    const controller = new AbortController();
    const first = pickMove(save, controller.signal);
    FakeWorker.made[0].onmessage({ data: reply });
    await first;

    const second = pickMove(save);
    controller.abort();
    FakeWorker.made[0].onmessage({ data: reply });
    assert.deepEqual(await second, reply);
  });
});

describe('when the worker cannot run', () => {
  test('thinks without it if it fails to load', async () => {
    const picked = pickMove(save);
    FakeWorker.made[0].onerror();

    assert.match((await picked).from, /^[a-h][12]$/);
    assert.equal(FakeWorker.made[0].terminated, true);
  });

  test('thinks without it if the browser has none', async () => {
    delete globalThis.Worker;

    assert.match((await pickMove(save)).from, /^[a-h][12]$/);
  });

  test('can still be stopped', async () => {
    delete globalThis.Worker;
    const controller = new AbortController();
    const picked = pickMove(save, controller.signal);
    controller.abort();

    await assert.rejects(picked, { name: 'AbortError' });
  });

  test('rejects when the game is over', async () => {
    delete globalThis.Worker;

    await assert.rejects(pickMove(saveOf('easy', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')));
  });
});
