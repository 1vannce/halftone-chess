// What happens to a king: it shivers when it is in check. At checkmate it topples and
// bursts, and a ring of dots sweeps the island. The words are in src/ui/ending.js.
import { MathUtils } from '../../vendor/three/three.module.js';

const SHIVER = 0.6; // seconds
// The moments of the finale, in seconds
const FALL_FROM = 0.25;
const FALL_TO = 0.8;
export const BURST_AT = 1.1;
const WORD_AT = 1.5;
export const FINALE_TIME = 2.7;

const SWEEP_REACH = 20; // in board squares, enough to leave the island from any corner
const BASE = 0.39; // from the middle of the king to its edge
const HEIGHT = 1.215;
const DOWN = Math.PI / 2;

const { clamp } = MathUtils;

// How far a king in check leans, and how big its rays are
export function shiverAt(time) {
  // Also for Infinity, which has no sine
  if (time >= SHIVER) return { lean: 0, rays: 1 };
  const left = 1 - time / SHIVER;
  return { lean: 0.16 * left * Math.sin(time * 38), rays: 1 + 0.3 * left * Math.abs(Math.sin(time * 10)) };
}

// How far the beaten king leans. It first sways the other way, then falls on its side.
export function toppleAt(time) {
  const sway = -0.12 * Math.sin(clamp(time / FALL_FROM, 0, 1) * Math.PI);
  return sway + DOWN * clamp((time - FALL_FROM) / (FALL_TO - FALL_FROM), 0, 1) ** 2;
}

// Leans a king to the right of the player, over the edge of its base. On its way down
// the base slips back, so the king ends in the middle of its own tile.
export function leanKing(king, angle, { x, z }) {
  const edge = BASE * Math.sign(angle);
  const slip = (BASE + HEIGHT / 2) * clamp(angle / DOWN, 0, 1);
  const right = edge * (1 - Math.cos(angle)) - slip;
  const facing = king.rotation.y;
  king.rotation.z = -angle;
  king.position.set(
    x + right * Math.cos(facing),
    edge * Math.sin(angle),
    z - right * Math.sin(facing),
  );
}

// burst: from createBurst(). sweep: from halftone.js. growCheck: from createMarks().
// onWord(): the king is gone, or a draw is still, so the big word can come.
export function createFinale({ burst, sweep, growCheck, onWord }) {
  // What plays now: { kind, king, color, home, time }. A king that lies on its tile
  // stays here too, because it falls to the other side when the players change sides.
  let act = null;

  // kind: 'check', 'checkmate', 'draw', or 'lying' for the end of a loaded game.
  // Call when the pieces have just been made, and nothing leans yet.
  function begin(kind, king, color) {
    const { x, z } = king.position;
    act = { kind, king, color, home: { x, z }, time: 0 };
  }

  function stop() {
    act = null;
    sweep.value.z = 0;
    growCheck(1);
  }

  function playCheck({ king, home, time }) {
    const { lean, rays } = shiverAt(time);
    leanKing(king, lean, home);
    growCheck(rays);
    if (time >= SHIVER) act = null;
  }

  function playCheckmate({ king, color, home, time }, before) {
    const isNow = (moment) => before < moment && time >= moment;
    if (isNow(WORD_AT)) onWord();
    if (isNow(BURST_AT) && time < Infinity) {
      king.visible = false;
      burst.start(color, home, 1.7);
    }
    const swept = clamp((time - BURST_AT) / (FINALE_TIME - BURST_AT), 0, 1);
    sweep.value.set(home.x, home.z, swept < 1 ? swept * SWEEP_REACH : 0);
    if (king.visible) leanKing(king, toppleAt(time), home);
    // With reduced motion the king does not burst, it only lies there
    if (time === Infinity) act.kind = 'lying';
    else if (time >= FINALE_TIME) act = null;
  }

  // Nothing begins before the last move has come to rest, which isStill says.
  // "seconds" is the time since the last update, or Infinity to skip the motion.
  // Returns true when the king moved.
  function update(seconds, isStill) {
    if (!act || (act.time === 0 && !isStill)) return false;
    const before = act.time;
    act.time += seconds;
    if (act.kind === 'lying') {
      leanKing(act.king, DOWN, act.home);
      return false;
    }
    if (act.kind === 'check') playCheck(act);
    else if (act.kind === 'checkmate') playCheckmate(act, before);
    else {
      act = null;
      onWord();
    }
    return true;
  }

  return { begin, stop, update };
}
