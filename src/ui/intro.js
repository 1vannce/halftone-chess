// The title over the intro, and the ways to skip it. It covers the whole page,
// so the tap that skips never reaches a piece or a button under it.

const LIFT_TIME = 400; // ms, a click comes well within this after the finger lifts
// Letters, digits, space and the keys that the game uses. Others, such as F5 or the
// volume, are left alone.
const SKIP_KEYS = /^(.|Enter|Escape|Tab|Arrow\w+)$/;

// Shows the title for this many seconds. onEnd runs once: when the time is up,
// after a tap or a key, or when the returned function is called.
export function showIntro(seconds, onEnd) {
  const cover = document.createElement('button');
  cover.id = 'intro';
  cover.type = 'button';
  cover.innerHTML = `
    <span class="intro-title" aria-hidden="true">Halftone Chess</span>
    <span class="intro-skip">Skip intro</span>`;

  let ended = false;
  let fingerDown = false;

  function end() {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    delete document.body.dataset.intro;
    // The cover stays, out of sight, until the finger is up and its click is over
    if (!fingerDown) cover.remove();
    onEnd();
  }

  function onKey(event) {
    // Leave browser and screen reader shortcuts alone
    if (event.ctrlKey || event.altKey || event.metaKey || !SKIP_KEYS.test(event.key)) return;
    // The key that skipped may still be held down, so stay until the next one
    if (ended && !event.repeat) {
      document.removeEventListener('keydown', onKey, { capture: true });
      return;
    }
    // Tab may go on to the first button. Other keys only skip.
    if (event.key !== 'Tab') {
      event.preventDefault();
      event.stopPropagation();
    }
    end();
  }

  cover.addEventListener('pointerdown', () => {
    fingerDown = true;
    end();
  });
  for (const type of ['pointerup', 'pointercancel']) {
    // A drag or a long press ends without a click
    cover.addEventListener(type, () => setTimeout(() => cover.remove(), LIFT_TIME));
  }
  cover.addEventListener('click', () => {
    fingerDown = false;
    end();
    cover.remove();
  });

  // A timer and not the drawing, so the game can be played even if drawing stops
  const timer = setTimeout(end, seconds * 1000);
  document.addEventListener('keydown', onKey, { capture: true });
  document.body.dataset.intro = '';
  document.body.append(cover);
  return end;
}
