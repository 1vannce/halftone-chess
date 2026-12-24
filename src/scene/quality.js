// Keeps the game at 30 frames per second or more. When a device is too slow, the
// picture gets simpler, one step at a time. It never goes back up while the page is
// open, or it would keep changing between two steps.

// Resolution and shadows go first, and the dots on the island and the board last
export const LEVELS = [
  { maxPixelRatio: 2, shadowSize: 1024, dots: true },
  { maxPixelRatio: 1.5, shadowSize: 512, dots: true },
  { maxPixelRatio: 1, shadowSize: 512, dots: true },
  { maxPixelRatio: 1, shadowSize: 512, dots: false },
];

const GOAL = 30; // frames per second
const CHECK_TIME = 500; // ms, short enough to notice a single move that is slow
// Two slow checks within this many are too much. One can be a hiccup.
const MEMORY = 20;

export function createQuality() {
  let level = 0;
  let last = null;
  let elapsed = 0;
  let frames = 0;
  let isSettling = true;
  let sinceSlow = Infinity; // checks since the last slow one

  // Call at the start, after a change and after a break. The first check then does not
  // count, because the browser is still busy getting things ready.
  function settle() {
    last = null;
    elapsed = 0;
    frames = 0;
    isSettling = true;
  }

  // Returns true when this check was one too many
  function isTooSlow() {
    const isSlow = Math.round((frames * 1000) / elapsed) < GOAL;
    elapsed = 0;
    frames = 0;
    if (isSettling) {
      isSettling = false;
      return false;
    }
    sinceSlow += 1;
    if (!isSlow) return false;
    const isSecond = sinceSlow <= MEMORY;
    sinceSlow = 0;
    return isSecond;
  }

  // Call once per frame with the time in milliseconds. Returns true when the picture
  // must get simpler, see settings().
  function frame(now) {
    if (last !== null) {
      elapsed += now - last;
      frames += 1;
    }
    last = now;
    if (level === LEVELS.length - 1 || elapsed < CHECK_TIME || !isTooSlow()) return false;
    level += 1;
    sinceSlow = Infinity;
    settle();
    return true;
  }

  return { frame, settle, settings: () => LEVELS[level] };
}
