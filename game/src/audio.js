// Synthesized sound with WebAudio: no audio files, no network. The context is created on the
// first user gesture (browser autoplay rules) and every effect is a few oscillators.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensureContext() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);
    return true;
  }

  function tone(frequency, seconds, type, volume, delay = 0, slideTo = null) {
    if (muted || !ensureContext()) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  }

  return {
    get muted() {
      return muted;
    },
    unlock() {
      ensureContext();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    click() {
      tone(660, 0.08, 'triangle', 0.12);
    },
    stepTick() {
      tone(190, 0.045, 'sine', 0.035);
    },
    wispChime(collected) {
      const base = 880 + collected * 160;
      tone(base, 0.35, 'sine', 0.16);
      tone(base * 1.5, 0.45, 'sine', 0.1, 0.07);
    },
    gateOpenFanfare() {
      for (const [index, note] of [523, 659, 784, 1047].entries()) {
        tone(note, 0.5, 'triangle', 0.16, index * 0.11);
      }
    },
    lockedBuzz() {
      tone(140, 0.22, 'square', 0.07, 0, 110);
    },
    sentinelThud() {
      tone(90, 0.4, 'sine', 0.3, 0, 45);
      tone(220, 0.18, 'triangle', 0.1, 0.02, 130);
    },
    depthComplete() {
      for (const [index, note] of [659, 784, 988, 1319].entries()) {
        tone(note, 0.55, 'triangle', 0.15, index * 0.12);
      }
    },
    victoryArpeggio() {
      for (const [index, note] of [523, 659, 784, 1047, 784, 1047, 1319, 1568].entries()) {
        tone(note, 0.7, 'triangle', 0.16, index * 0.14);
      }
    },
  };
}
