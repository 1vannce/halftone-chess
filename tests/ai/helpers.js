// Random numbers that are the same on every run (mulberry32), so that a test
// with luck in it cannot pass one day and fail the next
export function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

// A save as toSave() makes it, for a position and the moves played from it
export function saveOf(level, startFen, moves = []) {
  return { version: 1, settings: { mode: 'computer', playerColor: 'w', level, startFen }, moves };
}
