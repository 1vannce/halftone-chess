// Plays the sounds, once the browser allows it.
// Browsers only allow sound after a tap, so nothing audio related exists before the
// first unlock(). If audio is missing or blocked, every call here quietly does nothing.

import { playSound } from './sounds.js';

export function createPlayer({ muted = false } = {}) {
  let context = null;
  let output = null;

  // Call on every tap. A phone can pause sound again, for example during a call.
  function unlock() {
    if (muted) return;
    try {
      if (!context) {
        const created = new AudioContext();
        output = new GainNode(created);
        output.connect(created.destination);
        context = created;
      }
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch {
      // No sound here. The next tap tries again.
    }
  }

  return {
    unlock,

    play(names) {
      // Sounds sent to a paused context would all come out at once later
      if (muted || context?.state !== 'running') return;
      try {
        for (const name of names) playSound(context, output, name);
      } catch (error) {
        console.warn('A sound could not be played.', error);
      }
    },

    // Call from a tap, so that turning the sound on also unlocks it
    setMuted(value) {
      muted = value;
      // Also silences a sound that is still playing
      if (output) output.gain.value = muted ? 0 : 1;
      unlock();
    },
  };
}
