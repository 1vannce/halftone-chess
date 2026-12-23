// Asks the computer opponent for a move.

import { chooseMove } from './choose-move.js';

// A worker that has finished its last move. Reusing it saves loading it again.
let idleWorker = null;

// save: the plain data from toSave() in src/game/save.js
// signal: an AbortSignal that stops the thinking, for undo and a new game
// Returns a promise of { from, to, promotion }, to be played through Game.
// It rejects with signal.reason when stopped.
export async function pickMove(save, signal) {
  signal?.throwIfAborted();
  try {
    return await askWorker(save, signal);
  } catch {
    // Stopped, or the worker could not run. Then think here instead, after a
    // short break that lets the screen show the last move.
    signal?.throwIfAborted();
    await new Promise((resolve) => setTimeout(resolve, 50));
    signal?.throwIfAborted();
    return chooseMove(save);
  }
}

function askWorker(save, signal) {
  return new Promise((resolve, reject) => {
    const worker = idleWorker ?? startWorker();
    idleWorker = null;

    const finish = () => {
      worker.onmessage = null;
      worker.onerror = null;
      signal?.removeEventListener('abort', stop);
    };
    const stop = () => {
      finish();
      worker.terminate();
      reject(new Error('The worker was stopped'));
    };

    worker.onmessage = ({ data }) => {
      finish();
      idleWorker = worker;
      resolve(data);
    };
    worker.onerror = stop;
    signal?.addEventListener('abort', stop);
    worker.postMessage(save);
  });
}

function startWorker() {
  return new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
}
