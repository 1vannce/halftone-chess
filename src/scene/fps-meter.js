// Counts frames per second and runs a one-minute speed check.
// The check passes when every full second reaches the goal, in whole frames.
// Screens that run at 30 often measure 29.97, so the speed is rounded first.
export function createFpsMeter({ seconds = 60, goal = 30, warmup = 2 } = {}) {
  let last;
  let elapsed;
  let frames;
  let warmupLeft;
  let history;
  let current;

  function restart() {
    last = null;
    elapsed = 0;
    frames = 0;
    warmupLeft = warmup;
    history = [];
    current = 0;
  }

  // Call when the page was hidden, so the gap does not count as a slow frame.
  function skipGap() {
    last = null;
  }

  // Call once per frame with the time in milliseconds.
  function frame(now) {
    if (last !== null) {
      elapsed += now - last;
      frames += 1;
    }
    last = now;
    if (elapsed < 1000) return;

    current = (frames * 1000) / elapsed;
    if (warmupLeft > 0) warmupLeft -= 1;
    else if (history.length < seconds) history.push({ frames, elapsed });
    elapsed = 0;
    frames = 0;
  }

  function result() {
    const totalFrames = history.reduce((sum, second) => sum + second.frames, 0);
    const totalTime = history.reduce((sum, second) => sum + second.elapsed, 0);
    const lowest = Math.min(...history.map((second) => (second.frames * 1000) / second.elapsed));
    const done = history.length >= seconds;
    return {
      current,
      average: history.length ? (totalFrames * 1000) / totalTime : 0,
      lowest: history.length ? lowest : 0,
      secondsLeft: seconds - history.length,
      done,
      passed: done && Math.round(lowest) >= goal,
    };
  }

  restart();
  return { frame, result, restart, skipGap };
}
