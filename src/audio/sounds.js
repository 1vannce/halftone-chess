// Every sound in the game, made in code from short notes and bursts of noise.

// Each part starts "at" seconds after the sound begins and fades out over "length".
// A note slides from one pitch to another, in hertz. Noise passes a filter at "pitch".
// Small phone speakers hardly play anything under 300 hertz, so little goes below that.
const SOUNDS = {
  // A soft tap, like a small vinyl toy put down on a table
  move: [
    { wave: 'sine', from: 760, to: 360, at: 0, length: 0.09, volume: 0.4 },
    { wave: 'noise', pitch: 1800, at: 0, length: 0.03, volume: 0.25 },
  ],
  // A pop that goes up, with a puff of dots
  capture: [
    { wave: 'sine', from: 340, to: 1100, at: 0, length: 0.12, volume: 0.45 },
    { wave: 'noise', pitch: 2600, at: 0.03, length: 0.16, volume: 0.3 },
  ],
  // The next three follow a tap or a pop, so they start a little later
  check: [
    { wave: 'triangle', from: 880, to: 880, at: 0.14, length: 0.14, volume: 0.25 },
    { wave: 'triangle', from: 1175, to: 1175, at: 0.24, length: 0.24, volume: 0.25 },
  ],
  checkmate: [
    { wave: 'triangle', from: 523, to: 523, at: 0.16, length: 0.3, volume: 0.25 },
    { wave: 'triangle', from: 659, to: 659, at: 0.28, length: 0.3, volume: 0.25 },
    { wave: 'triangle', from: 784, to: 784, at: 0.4, length: 0.3, volume: 0.25 },
    { wave: 'triangle', from: 1047, to: 1047, at: 0.52, length: 0.8, volume: 0.3 },
  ],
  draw: [
    { wave: 'triangle', from: 659, to: 659, at: 0.16, length: 0.35, volume: 0.25 },
    { wave: 'triangle', from: 523, to: 523, at: 0.36, length: 0.6, volume: 0.25 },
  ],
};

export const SOUND_NAMES = Object.keys(SOUNDS);

// The sounds for a move that was just played in this game
export function moveSounds(game, move) {
  const landing = move.captured ? 'capture' : 'move';
  if (game.result) return [landing, game.result.reason === 'checkmate' ? 'checkmate' : 'draw'];
  return game.inCheck ? [landing, 'check'] : [landing];
}

function createSource(context, { wave, from, to, pitch, length }, start) {
  if (wave !== 'noise') {
    const note = new OscillatorNode(context, { type: wave, frequency: from });
    note.frequency.setValueAtTime(from, start);
    note.frequency.exponentialRampToValueAtTime(to, start + length);
    return { source: note, end: note };
  }

  const buffer = new AudioBuffer({
    length: Math.ceil(length * context.sampleRate),
    sampleRate: context.sampleRate,
  });
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  const source = new AudioBufferSourceNode(context, { buffer });
  const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency: pitch });
  return { source, end: source.connect(filter) };
}

// Plays one sound now, into the given output node
export function playSound(context, output, name) {
  for (const part of SOUNDS[name]) {
    const start = context.currentTime + part.at;
    const stop = start + part.length;
    const { source, end } = createSource(context, part, start);

    // A very short rise and a fade to almost nothing, so no part starts or ends with a click
    const fade = new GainNode(context, { gain: 0 });
    fade.gain.setValueAtTime(0, start);
    fade.gain.linearRampToValueAtTime(part.volume, start + 0.004);
    fade.gain.exponentialRampToValueAtTime(0.0005, stop);

    end.connect(fade).connect(output);
    source.start(start);
    source.stop(stop);
  }
}
