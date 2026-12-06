// Tiny WebAudio synth bleeps (oscillator only, no audio files): a blip for a
// scan, a chime for a find, a low alarm for danger. The context is created
// on the first user gesture, so it never blocks the page loading.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    }
    if (context.state === 'suspended') context.resume();
    return context;
  }

  function tone(freq, seconds, type, gainValue, when = 0) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const start = ctx.currentTime + when;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    /** Call from a user gesture so the browser allows sound. */
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    scan() { tone(880, 0.12, 'sine', 0.08); tone(1320, 0.16, 'sine', 0.05, 0.09); },
    collect() { tone(523, 0.12, 'triangle', 0.09); tone(784, 0.2, 'triangle', 0.09, 0.08); },
    relic() { tone(392, 0.16, 'triangle', 0.1); tone(523, 0.16, 'triangle', 0.1, 0.12); tone(784, 0.3, 'triangle', 0.1, 0.24); },
    dock() { tone(330, 0.15, 'sine', 0.08); tone(494, 0.25, 'sine', 0.08, 0.1); },
    hit() { tone(140, 0.25, 'sawtooth', 0.12); },
    alarm() { tone(220, 0.3, 'square', 0.06); tone(220, 0.3, 'square', 0.06, 0.35); },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.09, i * 0.14));
    },
  };
}
