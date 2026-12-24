/**
 * Echoes of Christmas — Procedural Web Audio Soundscape
 *
 * Zero external audio assets. Uses Web Audio API oscillators and filtered noise
 * to synthesize warm music-box celesta chimes, snow footsteps, brass gate tones,
 * crystalline rewind ripples, and a joyous Christmas victory fanfare.
 */

const STORAGE_KEY = 'echoes-of-christmas-muted';

function loadMutedPref() {
  try {
    return window.localStorage?.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMutedPref(muted) {
  try {
    window.localStorage?.setItem(STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function createAudio(options = {}) {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = options.muted ?? loadMutedPref();
  let ambientTimer = null;
  let ambientStep = 0;
  let destroyed = false;
  const lastBellTimeByNote = new Map();
  let lastCelebrationAudioAt = -Infinity;

  const BELL_FREQUENCIES = Object.freeze({
    C: 523.25, // C5 — warm golden chime
    D: 587.33,
    E: 659.25, // E5 — bright mid chime
    F: 698.46,
    G: 783.99, // G5 — sparkling high chime
    A: 880.0,
    B: 987.77,
  });

  const ensureContext = () => {
    if (destroyed) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.42;
      master.connect(ctx.destination);
      buildNoiseBuffer();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  function buildNoiseBuffer() {
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buf;
  }

  function playTone(freq, {
    duration = 0.35,
    type = 'sine',
    gain = 0.16,
    delay = 0,
    detune = 0,
    attack = 0.01,
  } = {}) {
    const c = ensureContext();
    if (!c || muted || !master) return;
    const start = c.currentTime + delay;

    const osc = c.createOscillator();
    const env = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (detune) osc.detune.setValueAtTime(detune, start);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(env);
    env.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  /** Celesta-like music-box chime with warm octave overtone. */
  function playCelesta(freq, delay = 0, gain = 0.14, duration = 0.72) {
    playTone(freq, { type: 'sine', gain, delay, duration, attack: 0.008 });
    playTone(freq * 2, { type: 'triangle', gain: gain * 0.24, delay, duration: duration * 0.45, attack: 0.005 });
  }

  function playSnowStep(isEcho = false) {
    const c = ensureContext();
    if (!c || muted || !master || !noiseBuffer) return;
    const start = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isEcho ? 2400 : 1200 + Math.random() * 280;
    filter.Q.value = isEcho ? 3.2 : 1.8;

    const env = c.createGain();
    const peak = isEcho ? 0.045 : 0.09;
    env.gain.setValueAtTime(0.001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, start + 0.085);

    src.connect(filter);
    filter.connect(env);
    env.connect(master);
    src.start(start);
    src.stop(start + 0.1);
  }

  /** Soft, magical Christmas bell chime with subtle harmonics. */
  function playBellNote(note, isEcho = false) {
    const key = String(note || 'C').toUpperCase();
    const freq = BELL_FREQUENCIES[key] || BELL_FREQUENCIES.C;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastBellTimeByNote.get(key) ?? -Infinity;
    // Prevent duplicate playback when the same note is reported twice on one turn.
    if (now - prev < 60) return;
    lastBellTimeByNote.set(key, now);

    const vol = isEcho ? 0.14 : 0.16;
    playTone(freq, { type: 'sine', gain: vol, duration: 1.05, attack: 0.008 });
    playTone(freq * 2, { type: 'triangle', gain: vol * 0.28, duration: 0.55, attack: 0.006 });
    playTone(freq * 3, { type: 'sine', gain: vol * 0.10, duration: 0.34, attack: 0.005 });
  }

  function play(eventName, payload = {}) {
    if (muted || destroyed) return;
    switch (eventName) {
      case 'step':
        playSnowStep(!!payload.isEcho);
        break;
      case 'bell':
      case 'bellRung':
        playBellNote(payload.note, (payload.actor ?? 0) > 0 || !!payload.isEcho);
        break;
      case 'melodyComplete': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, i) => playCelesta(n, i * 0.085, 0.13, 1.05));
        break;
      }
      case 'melodyReset':
        playTone(440.0, { type: 'sine', gain: 0.08, duration: 0.22 });
        playTone(349.23, { type: 'sine', gain: 0.07, delay: 0.08, duration: 0.28 });
        break;
      case 'wait':
        playCelesta(587.33, 0, 0.055, 0.24); // gentle D5 tick
        break;
      case 'blocked':
        playTone(135, { type: 'triangle', gain: 0.11, duration: 0.12 });
        break;
      case 'uiClick':
        playCelesta(783.99, 0, 0.075, 0.2);
        break;
      case 'plateOn':
        playCelesta(523.25, 0, 0.13, 0.55);
        playCelesta(659.25, 0.05, 0.10, 0.65);
        break;
      case 'plateOff':
        playTone(392.0, { type: 'sine', gain: 0.07, duration: 0.22 });
        break;
      case 'gateOpen':
        playTone(293.66, { type: 'triangle', gain: 0.12, duration: 0.35 });
        playCelesta(440.0, 0.04, 0.11, 0.65);
        playCelesta(587.33, 0.1, 0.09, 0.7);
        break;
      case 'gateClose':
        playTone(220.0, { type: 'triangle', gain: 0.10, duration: 0.26 });
        playTone(164.81, { type: 'sine', gain: 0.08, duration: 0.3 });
        break;
      case 'rewind':
      case 'echoSpawn': {
        // Dreamy ascending frost-bell arpeggio
        const notes = [880, 783.99, 659.25, 587.33, 880, 1174.66];
        notes.forEach((n, i) => playCelesta(n, i * 0.045, 0.10, 0.65));
        break;
      }
      case 'restart':
        playCelesta(493.88, 0, 0.09, 0.4);
        playCelesta(392.0, 0.07, 0.09, 0.5);
        break;
      case 'levelComplete': {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - lastCelebrationAudioAt < 600) break;
        lastCelebrationAudioAt = now;
        // Warm rising Christmas music-box bloom
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        notes.forEach((n, i) => playCelesta(n, i * 0.10, 0.13, 1.25));
        break;
      }
      case 'choirComplete': {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - lastCelebrationAudioAt < 600) break;
        lastCelebrationAudioAt = now;
        // Echo Choir C -> G -> E melody swelling into a warm Christmas chord
        const phrase = [523.25, 783.99, 659.25, 783.99, 1046.5];
        phrase.forEach((n, i) => {
          const delay = i * 0.14;
          playTone(n, { type: 'sine', gain: 0.13, delay, duration: 1.25, attack: 0.01 });
          playTone(n * 2, { type: 'triangle', gain: 0.036, delay, duration: 0.6, attack: 0.006 });
        });
        playCelesta(523.25, 0.72, 0.10, 1.8);
        playCelesta(659.25, 0.72, 0.09, 1.8);
        playCelesta(783.99, 0.72, 0.09, 1.8);
        break;
      }
      case 'victory': {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - lastCelebrationAudioAt < 600) break;
        lastCelebrationAudioAt = now;
        // Joyful Christmas celesta chorus
        const chord = [587.33, 739.99, 880.0, 1174.66];
        chord.forEach((n, i) => playCelesta(n, i * 0.08, 0.14, 1.6));
        const melody = [1174.66, 1046.5, 987.77, 880.0, 987.77, 1174.66, 1479.98];
        melody.forEach((n, i) => playCelesta(n, 0.52 + i * 0.18, 0.12, 1.35));
        break;
      }
      default:
        break;
    }
  }

  /** Optional delicate music-box ambient lullaby loop. */
  function startAmbient() {
    if (ambientTimer || destroyed) return;
    const scale = [587.33, 659.25, 739.99, 880.0, 1174.66, 987.77, 880.0, 739.99];
    ambientTimer = window.setInterval(() => {
      if (muted || destroyed || !ctx || ctx.state !== 'running') return;
      const n = scale[ambientStep % scale.length];
      ambientStep++;
      playCelesta(n * 0.5, 0, 0.032, 1.8);
    }, 1850);
  }

  function stopAmbient() {
    if (ambientTimer) {
      window.clearInterval(ambientTimer);
      ambientTimer = null;
    }
  }

  function setMuted(value) {
    muted = !!value;
    saveMutedPref(muted);
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.03);
    }
  }

  function isMuted() {
    return muted;
  }

  function unlock() {
    ensureContext();
  }

  // Unlock gracefully on first pointer/key gesture
  const onFirstGesture = () => {
    ensureContext();
    window.removeEventListener('pointerdown', onFirstGesture);
    window.removeEventListener('keydown', onFirstGesture);
  };
  window.addEventListener('pointerdown', onFirstGesture, { passive: true });
  window.addEventListener('keydown', onFirstGesture, { passive: true });

  return {
    play,
    unlock,
    setMuted,
    isMuted,
    toggleMute() {
      setMuted(!muted);
      return muted;
    },
    startAmbient,
    stopAmbient,
    destroy() {
      destroyed = true;
      stopAmbient();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
        master = null;
      }
    },
  };
}
