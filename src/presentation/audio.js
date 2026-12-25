/**
 * Echoes of Christmas — Original Procedural Soundtrack & Web Audio Engine
 *
 * Original composition ("Mistlewick Nocturne") featuring:
 *   - Shared procedural stereo hall reverb (ConvolverNode impulse response)
 *     so every instrument blooms warmly like a snowy village hall.
 *   - Acoustic-inspired instruments: warm felt piano, detuned string pad,
 *     crystalline celesta/music-box, tubular Christmas bells, sleigh bells,
 *     soft plucked bass, and a gentle winter night breeze ambience.
 *   - 64-step two-section (A + B) original score (~27s seamless loop) with
 *     distinct moods for Title, Level Select, Gameplay, Echo Choir, Pause,
 *     Level Complete, and Final Victory.
 *   - Three completely independent buses with separate Mute & Volume (0..1):
 *     Music, Sound Effects, and Santa Voice.
 *   - Automatic deduplicated bell step detection + 60ms same-note guard so
 *     coordinated events from `main.js` never double-play.
 */

const MUTE_KEY = 'echoes-of-christmas-muted';
const MUSIC_MUTE_KEY = 'echoes-of-christmas-music-muted';
const SFX_MUTE_KEY = 'echoes-of-christmas-sfx-muted';
const MUSIC_VOL_KEY = 'echoes-of-christmas-music-vol';
const SFX_VOL_KEY = 'echoes-of-christmas-sfx-vol';

function loadBool(key, defaultVal = false) {
  try {
    const sess = typeof window !== 'undefined' ? window.sessionStorage?.getItem(key) : null;
    if (sess === '1') return true;
    if (sess === '0') return false;
    const local = typeof window !== 'undefined' ? window.localStorage?.getItem(key) : null;
    if (local === '1') return true;
    if (local === '0') return false;
  } catch { /* ignore */ }
  return defaultVal;
}

function saveBool(key, value) {
  const flag = value ? '1' : '0';
  try { window.sessionStorage?.setItem(key, flag); } catch { /* ignore */ }
  try { window.localStorage?.setItem(key, flag); } catch { /* ignore */ }
}

function loadNumber(key, fallback) {
  try {
    const raw = (typeof window !== 'undefined' && window.sessionStorage?.getItem(key))
      ?? (typeof window !== 'undefined' && window.localStorage?.getItem(key));
    const num = Number(raw);
    if (raw !== null && raw !== undefined && Number.isFinite(num)) {
      return Math.max(0, Math.min(1, num));
    }
  } catch { /* ignore */ }
  return fallback;
}

function saveNumber(key, value) {
  const clamped = String(Math.max(0, Math.min(1, Number(value) || 0)).toFixed(2));
  try { window.sessionStorage?.setItem(key, clamped); } catch { /* ignore */ }
  try { window.localStorage?.setItem(key, clamped); } catch { /* ignore */ }
}

let activeAudioInstance = null;

export function getActiveAudio() {
  return activeAudioInstance;
}

// Original 64-step (A + B sections) winter composition in C major / A minor.
// 8 chords × 8 steps each, looping smoothly back to Cmaj7.
const CHORDS = Object.freeze([
  // Section A — Warm & welcoming ("Mistlewick Square")
  { pad: [261.63, 329.63, 392.00, 493.88], bass: 130.81, piano: [261.63, 329.63, 392.00, 523.25], arp: [523.25, 659.25, 783.99, 659.25] }, // Cmaj7
  { pad: [220.00, 261.63, 329.63, 392.00], bass: 110.00, piano: [220.00, 261.63, 329.63, 440.00], arp: [440.00, 523.25, 659.25, 523.25] }, // Am7
  { pad: [174.61, 220.00, 261.63, 329.63], bass: 87.31,  piano: [174.61, 220.00, 261.63, 392.00], arp: [349.23, 440.00, 523.25, 659.25] }, // Fmaj7
  { pad: [196.00, 246.94, 293.66, 392.00], bass: 98.00,  piano: [196.00, 246.94, 293.66, 440.00], arp: [392.00, 493.88, 587.33, 659.25] }, // G6
  // Section B — Hopeful & uplifting ("Lanterns in the Snow")
  { pad: [164.81, 196.00, 246.94, 329.63], bass: 82.41,  piano: [164.81, 246.94, 329.63, 392.00], arp: [392.00, 493.88, 659.25, 493.88] }, // Em7
  { pad: [174.61, 220.00, 261.63, 329.63], bass: 87.31,  piano: [174.61, 220.00, 329.63, 440.00], arp: [440.00, 523.25, 659.25, 523.25] }, // Fmaj7
  { pad: [146.83, 220.00, 261.63, 329.63], bass: 73.42,  piano: [146.83, 220.00, 261.63, 392.00], arp: [392.00, 440.00, 523.25, 659.25] }, // Dm9
  { pad: [196.00, 246.94, 293.66, 392.00], bass: 98.00,  piano: [196.00, 246.94, 349.23, 493.88], arp: [493.88, 587.33, 659.25, 783.99] }, // G7sus->resolve
]);

// Expressive original melody across 64 steps (Section A + Section B)
const MELODY_MAIN = Object.freeze([
  // Section A
  659.25, null, 783.99, null, 1046.50, null, 987.77, 783.99,
  659.25, null, 587.33, null, 523.25, null, null, 659.25,
  698.46, null, 880.00, null, 783.99, null, 659.25, null,
  587.33, null, 659.25, 783.99, 659.25, null, 587.33, null,
  // Section B
  783.99, null, 987.77, null, 1046.50, 987.77, 880.00, null,
  880.00, null, 783.99, 659.25, 523.25, null, 659.25, null,
  698.46, null, 659.25, 587.33, 523.25, null, 440.00, null,
  587.33, null, 659.25, null, 783.99, null, 659.25, null,
]);

// Spacious bell-friendly arrangement for The Echo Choir (harmonizes with C / G / E)
const MELODY_CHOIR = Object.freeze([
  523.25, null, null, null, 659.25, null, null, null,
  null, null, 783.99, null, null, null, 659.25, null,
  523.25, null, null, null, 440.00, null, null, null,
  392.00, null, null, 493.88, null, null, null, null,
  659.25, null, null, null, 783.99, null, null, null,
  null, null, 523.25, null, null, null, 659.25, null,
  587.33, null, null, null, 440.00, null, null, null,
  493.88, null, null, 587.33, null, null, null, null,
]);

// Musical bell pitches (C5, E5, G5 — warm, unmistakable C-major triad)
const BELL_FREQUENCIES = Object.freeze({
  C: 523.25,
  D: 587.33,
  E: 659.25,
  F: 698.46,
  G: 783.99,
  A: 880.00,
  B: 987.77,
});

const STEP_MS = 420; // ~71 BPM gentle winter eighth-note feel

export function createAudio(options = {}) {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let musicFilter = null;
  let sfxGain = null;
  let reverbNode = null;
  let reverbReturn = null;
  let noiseBuffer = null;
  let windSource = null;
  let windGain = null;

  let muted = Boolean(options.muted ?? loadBool(MUTE_KEY, false));
  let musicMuted = Boolean(options.musicMuted ?? loadBool(MUSIC_MUTE_KEY, false));
  let sfxMuted = Boolean(options.sfxMuted ?? loadBool(SFX_MUTE_KEY, false));
  let musicVolume = options.musicVolume ?? loadNumber(MUSIC_VOL_KEY, 0.72);
  let sfxVolume = options.sfxVolume ?? loadNumber(SFX_VOL_KEY, 0.85);

  let musicTimer = null;
  let musicStep = 0;
  let musicRunning = false;
  let duckTimer = null;
  let destroyed = false;

  // Adaptive scene state
  let scene = 'title';
  let echoCount = 0;
  let isChoirLevel = false;
  let prevMelodyProgress = 0;
  let prevLevelIndex = -1;
  let prevScreen = 'title';
  let prevTurnForBells = 0;
  let prevBellActors = new Map();
  let speechDucking = false;

  const lastBellTimeByNote = new Map();
  let lastCelebrationAudioAt = -Infinity;

  function computeMusicTargetGain() {
    if (muted || musicMuted) return 0;
    let sceneScale = 0.56;
    if (speechDucking) sceneScale = 0.14;
    else if (scene === 'paused') sceneScale = 0.22;
    else if (scene === 'levelComplete') sceneScale = 0.28;
    else if (scene === 'victory') sceneScale = 0.36;
    else if (scene === 'levelSelect') sceneScale = 0.58;
    else if (scene === 'title') sceneScale = 0.44;
    return musicVolume * sceneScale;
  }

  function computeFilterFreq() {
    if (scene === 'paused') return 780;
    if (speechDucking) return 1500;
    if (scene === 'title') return 2600;
    if (scene === 'levelSelect') return 3600;
    if (scene === 'victory') return 5200;
    return isChoirLevel ? 3400 : 3200;
  }

  function applyGainTargets(timeConstant = 0.14) {
    if (!ctx || !master || !musicGain || !sfxGain || !musicFilter) return;
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(muted ? 0 : 0.86, now, 0.04);
    musicGain.gain.setTargetAtTime(computeMusicTargetGain(), now, timeConstant);
    sfxGain.gain.setTargetAtTime(muted || sfxMuted ? 0 : sfxVolume * 0.78, now, 0.04);
    musicFilter.frequency.setTargetAtTime(computeFilterFreq(), now, 0.25);
    if (windGain) {
      const windLevel = muted || musicMuted || scene === 'paused' || speechDucking ? 0 : musicVolume * 0.014;
      windGain.gain.setTargetAtTime(windLevel, now, 0.45);
    }
  }

  function buildNoiseBuffer() {
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * 2.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    // Soft pink-ish noise for natural wind & snow footsteps
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.045 * white) / 1.045;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    noiseBuffer = buf;
  }

  /**
   * Build a lush 2.4s stereo concert-hall impulse response for warm acoustic bloom.
   */
  function buildReverbImpulse() {
    if (!ctx || typeof ctx.createConvolver !== 'function') return null;
    try {
      const duration = 2.4;
      const len = Math.floor(ctx.sampleRate * duration);
      const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          const decay = Math.pow(1 - i / len, 2.7);
          data[i] = (Math.random() * 2 - 1) * decay * 0.55;
        }
      }
      const convolver = ctx.createConvolver();
      convolver.buffer = impulse;
      return convolver;
    } catch {
      return null;
    }
  }

  function startWinterWind() {
    if (!ctx || !noiseBuffer || !musicFilter || windSource) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.8;

      windGain = ctx.createGain();
      windGain.gain.value = 0;

      src.connect(filter);
      filter.connect(windGain);
      windGain.connect(musicFilter);
      src.start();
      windSource = src;
    } catch { /* ignore in minimal mocks */ }
  }

  const ensureContext = () => {
    if (destroyed) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.86;
      master.connect(ctx.destination);

      // Shared warm hall reverb return
      reverbNode = buildReverbImpulse();
      if (reverbNode) {
        reverbReturn = ctx.createGain();
        reverbReturn.gain.value = 0.36;
        reverbNode.connect(reverbReturn);
        reverbReturn.connect(master);
      }

      musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.value = computeFilterFreq();
      musicFilter.Q.value = 0.55;

      musicGain = ctx.createGain();
      musicGain.gain.value = computeMusicTargetGain();
      musicFilter.connect(musicGain);
      musicGain.connect(master);
      if (reverbNode) musicGain.connect(reverbNode);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = muted || sfxMuted ? 0 : sfxVolume * 0.78;
      sfxGain.connect(master);
      if (reverbNode) sfxGain.connect(reverbNode);

      buildNoiseBuffer();
      startWinterWind();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  function duckMusic(durationMs = 1800) {
    if (!ctx || !musicGain || muted || musicMuted) return;
    musicGain.gain.setTargetAtTime(Math.min(computeMusicTargetGain(), musicVolume * 0.14), ctx.currentTime, 0.08);
    if (duckTimer) window.clearTimeout(duckTimer);
    duckTimer = window.setTimeout(() => {
      duckTimer = null;
      applyGainTargets(0.4);
    }, durationMs);
  }

  function playTone(freq, {
    duration = 0.45,
    type = 'sine',
    gain = 0.14,
    delay = 0,
    detune = 0,
    attack = 0.012,
    bus = 'sfx',
  } = {}) {
    const c = ensureContext();
    if (!c || muted || destroyed) return;
    const dest = bus === 'music' ? musicFilter : sfxGain;
    if (!dest) return;
    if (bus === 'sfx' && sfxMuted) return;
    if (bus === 'music' && musicMuted) return;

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
    env.connect(dest);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  /** Warm felt-piano note (soft fundamental + subtle 2nd/3rd harmonics). */
  function playFeltPiano(freq, delay = 0, gain = 0.08, duration = 1.9, bus = 'music') {
    playTone(freq, { type: 'triangle', gain, delay, duration, attack: 0.016, bus });
    playTone(freq, { type: 'sine', gain: gain * 0.72, delay, duration: duration * 1.15, attack: 0.02, detune: 2, bus });
    playTone(freq * 2, { type: 'sine', gain: gain * 0.18, delay, duration: duration * 0.52, attack: 0.012, bus });
    playTone(freq * 3, { type: 'sine', gain: gain * 0.05, delay, duration: duration * 0.25, attack: 0.008, bus });
  }

  /** Sparkling celesta / music-box note with soft crystalline shimmer. */
  function playCelesta(freq, delay = 0, gain = 0.10, duration = 1.25, bus = 'sfx') {
    playTone(freq, { type: 'sine', gain, delay, duration, attack: 0.009, bus });
    playTone(freq * 2, { type: 'sine', gain: gain * 0.30, delay, duration: duration * 0.65, attack: 0.006, detune: 3, bus });
    playTone(freq * 3.01, { type: 'triangle', gain: gain * 0.08, delay, duration: duration * 0.32, attack: 0.004, bus });
  }

  /** Lush warm string-pad chord with gentle stereo-like detune swell. */
  function playPadChord(freqs, duration = 4.2, gain = 0.028) {
    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      playTone(f, { type: 'triangle', gain, duration, attack: 0.75, detune: -5, bus: 'music' });
      playTone(f, { type: 'sine', gain: gain * 0.85, duration: duration * 1.05, attack: 0.85, detune: 5, bus: 'music' });
    }
  }

  /** Delicate filtered sleigh-bell shimmer. */
  function playSleighGlint(gain = 0.024, delay = 0, bus = 'music') {
    const c = ensureContext();
    if (!c || muted || destroyed || !noiseBuffer) return;
    const dest = bus === 'music' ? musicFilter : sfxGain;
    if (!dest || (bus === 'music' && musicMuted) || (bus === 'sfx' && sfxMuted)) return;

    const start = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = c.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 6200 + Math.random() * 800;
    hp.Q.value = 2.6;

    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);

    src.connect(hp);
    hp.connect(env);
    env.connect(dest);
    src.start(start);
    src.stop(start + 0.16);
  }

  /** Crisp, soft snow-crunch footstep (echoes sound lighter and frostier). */
  function playSnowStep(isEcho = false) {
    const c = ensureContext();
    if (!c || muted || sfxMuted || !sfxGain || !noiseBuffer) return;
    const start = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isEcho ? 2550 : 950 + Math.random() * 240;
    filter.Q.value = isEcho ? 2.8 : 1.4;

    const env = c.createGain();
    const peak = isEcho ? 0.048 : 0.11;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);

    src.connect(filter);
    filter.connect(env);
    env.connect(sfxGain);
    src.start(start);
    src.stop(start + 0.13);
    if (isEcho) {
      playCelesta(1568, 0.01, 0.016, 0.25, 'sfx');
    }
  }

  /**
   * Rich tubular Christmas bell chime using classic bell partial ratios
   * (1.0, 2.0, 2.756, 4.07) with smooth attack, shimmer, and 60ms debounce.
   */
  function playBellNote(note, isEcho = false) {
    const key = String(note || 'C').toUpperCase();
    const freq = BELL_FREQUENCIES[key] || BELL_FREQUENCIES.C;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastBellTimeByNote.get(key) ?? -Infinity;
    if (now - prev < 60) return;
    lastBellTimeByNote.set(key, now);

    const vol = isEcho ? 0.14 : 0.16;
    // Fundamental + octave hum + characteristic minor-ish bell shimmer partials
    playTone(freq, { type: 'sine', gain: vol, duration: 1.85, attack: 0.006, bus: 'sfx' });
    playTone(freq * 2.0, { type: 'sine', gain: vol * 0.42, duration: 1.15, attack: 0.005, detune: 2, bus: 'sfx' });
    playTone(freq * 2.756, { type: 'sine', gain: vol * 0.16, duration: 0.72, attack: 0.004, bus: 'sfx' });
    playTone(freq * 4.07, { type: 'sine', gain: vol * 0.07, duration: 0.36, attack: 0.003, bus: 'sfx' });
    playSleighGlint(isEcho ? 0.018 : 0.012, 0.01, 'sfx');
  }

  /** One scheduler tick of the 64-step original adaptive Christmas score. */
  function tickMusic() {
    if (destroyed || muted || musicMuted || !ctx || ctx.state !== 'running') return;
    if (scene === 'victory') return; // Victory plays its own festive theme.

    const stepIdx = musicStep % 64;
    const chord = CHORDS[Math.floor(stepIdx / 8)];

    // Warm sustained string pad on each chord change
    if (stepIdx % 8 === 0) {
      playPadChord(chord.pad, 4.1, scene === 'paused' ? 0.018 : 0.026);
    }

    // Soft felt-piano broken accompaniment chords (gives a real musical pulse!)
    if (scene !== 'levelComplete' && stepIdx % 4 === 0) {
      const pIdx = Math.floor((stepIdx % 8) / 4);
      const pNote = chord.piano[pIdx];
      playFeltPiano(pNote, 0, scene === 'title' ? 0.055 : 0.062, 1.85, 'music');
      playFeltPiano(chord.piano[pIdx + 2], 0.19, 0.036, 1.4, 'music');
    }

    // Lead celesta melody (spacious during Echo Choir so C/G/E bells shine)
    const melodyLine = isChoirLevel ? MELODY_CHOIR : MELODY_MAIN;
    const note = melodyLine[stepIdx];
    if (note && scene !== 'levelComplete') {
      playCelesta(note, 0, isChoirLevel ? 0.052 : 0.068, 1.55, 'music');
    }

    // Level Select: cheerful winter sleigh bells & sparkle
    if (scene === 'levelSelect' && stepIdx % 4 === 2) {
      playCelesta(chord.arp[Math.floor((stepIdx % 8) / 2)], 0, 0.030, 0.9, 'music');
      if (stepIdx % 8 === 2) playSleighGlint(0.018, 0, 'music');
    }

    // Layer 1 (1+ Echo): delicate harp-like echo arpeggio
    if (echoCount >= 1 && scene === 'playing' && stepIdx % 2 === 1) {
      const arpNote = chord.arp[Math.floor((stepIdx % 8) / 2)];
      playCelesta(arpNote, 0, isChoirLevel ? 0.022 : 0.036, 0.85, 'music');
    }

    // Layer 2 (2+ Echoes): warm acoustic bass & soft sleigh bells
    if (echoCount >= 2 && scene === 'playing') {
      if (stepIdx % 8 === 0 || stepIdx % 8 === 4) {
        playFeltPiano(chord.bass, 0, 0.072, 2.0, 'music');
      }
      if (stepIdx % 8 === 2 || stepIdx % 8 === 6) {
        playSleighGlint(0.018, 0, 'music');
      }
    }

    musicStep = (musicStep + 1) % 64;
  }

  function startAmbient() {
    if (musicTimer || destroyed) return;
    musicRunning = true;
    musicTimer = window.setInterval(tickMusic, STEP_MS);
  }

  function stopAmbient() {
    musicRunning = false;
    if (musicTimer) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function play(eventName, payload = {}) {
    if (muted || destroyed) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();

    switch (eventName) {
      case 'step':
        playSnowStep(Boolean(payload.isEcho));
        break;
      case 'wait':
        playFeltPiano(523.25, 0, 0.038, 0.45, 'sfx');
        break;
      case 'blocked':
        playTone(125, { type: 'triangle', gain: 0.085, duration: 0.12, bus: 'sfx' });
        break;
      case 'uiClick':
        playCelesta(783.99, 0, 0.055, 0.22, 'sfx');
        break;
      case 'plateOn':
        playTone(196.0, { type: 'triangle', gain: 0.08, duration: 0.18, bus: 'sfx' });
        playCelesta(523.25, 0.02, 0.10, 0.65, 'sfx');
        playCelesta(659.25, 0.07, 0.085, 0.72, 'sfx');
        break;
      case 'plateOff':
        playTone(392.0, { type: 'sine', gain: 0.05, duration: 0.24, bus: 'sfx' });
        break;
      case 'lanternOn':
        playCelesta(659.25, 0, 0.10, 0.75, 'sfx');
        playCelesta(783.99, 0.06, 0.095, 0.85, 'sfx');
        playCelesta(1046.5, 0.12, 0.09, 1.05, 'sfx');
        playSleighGlint(0.02, 0.04, 'sfx');
        break;
      case 'gateOpen':
        // Satisfying brass unlock + shimmering upward chord
        playTone(196.0, { type: 'triangle', gain: 0.11, duration: 0.42, bus: 'sfx' });
        playFeltPiano(392.0, 0.04, 0.09, 1.0, 'sfx');
        playCelesta(523.25, 0.08, 0.10, 0.9, 'sfx');
        playCelesta(659.25, 0.14, 0.095, 1.0, 'sfx');
        playCelesta(783.99, 0.20, 0.09, 1.2, 'sfx');
        playSleighGlint(0.024, 0.12, 'sfx');
        break;
      case 'gateClose':
        playTone(220.0, { type: 'triangle', gain: 0.08, duration: 0.26, bus: 'sfx' });
        playTone(164.81, { type: 'sine', gain: 0.065, duration: 0.30, bus: 'sfx' });
        break;
      case 'bell':
      case 'bellRung':
        playBellNote(payload.note, (payload.actor ?? 0) > 0 || Boolean(payload.isEcho));
        break;
      case 'melodyComplete': {
        duckMusic(2200);
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, i) => playCelesta(n, i * 0.10, 0.12, 1.45, 'sfx'));
        playSleighGlint(0.03, 0.28, 'sfx');
        break;
      }
      case 'melodyReset':
        playFeltPiano(392.0, 0, 0.065, 0.42, 'sfx');
        playFeltPiano(329.63, 0.10, 0.055, 0.48, 'sfx');
        break;
      case 'rewind':
      case 'echoSpawn': {
        // Dreamy crystalline reverse-bell shimmer
        const notes = [1046.5, 880.0, 783.99, 659.25, 783.99, 1046.5];
        notes.forEach((n, i) => playCelesta(n, i * 0.048, 0.085, 0.85, 'sfx'));
        playSleighGlint(0.022, 0.10, 'sfx');
        break;
      }
      case 'restart':
        playFeltPiano(493.88, 0, 0.07, 0.55, 'sfx');
        playFeltPiano(392.0, 0.09, 0.065, 0.65, 'sfx');
        break;
      case 'levelComplete':
      case 'choirComplete': {
        if (now - lastCelebrationAudioAt < 650) break;
        lastCelebrationAudioAt = now;
        duckMusic(2800);
        if (isChoirLevel || eventName === 'choirComplete') {
          playPadChord([261.63, 329.63, 392.00, 523.25], 3.0, 0.034);
          const phrase = [523.25, 783.99, 659.25, 783.99, 1046.5];
          phrase.forEach((n, i) => playCelesta(n, i * 0.14, 0.12, 1.5, 'sfx'));
          playSleighGlint(0.03, 0.45, 'sfx');
        } else {
          playPadChord([261.63, 329.63, 392.00], 2.5, 0.028);
          const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
          notes.forEach((n, i) => playCelesta(n, i * 0.11, 0.115, 1.4, 'sfx'));
          playSleighGlint(0.024, 0.30, 'sfx');
        }
        break;
      }
      case 'victory': {
        if (now - lastCelebrationAudioAt < 650) break;
        lastCelebrationAudioAt = now;
        // Original uplifting Christmas finale ("Lights of Mistlewick")
        playPadChord([261.63, 329.63, 392.00, 523.25], 4.8, 0.044);
        playFeltPiano(130.81, 0.0, 0.09, 2.4, 'music');
        playFeltPiano(174.61, 2.1, 0.08, 2.4, 'music');
        playFeltPiano(196.00, 3.2, 0.08, 2.6, 'music');
        const fanfare = [
          [523.25, 0.00], [659.25, 0.24], [783.99, 0.48], [1046.50, 0.74],
          [987.77, 1.20], [880.00, 1.46], [783.99, 1.72], [880.00, 2.10],
          [783.99, 2.44], [659.25, 2.76], [783.99, 3.12], [1046.50, 3.60],
        ];
        fanfare.forEach(([n, delay], i) => {
          playCelesta(n, delay, i === fanfare.length - 1 ? 0.14 : 0.11, i === fanfare.length - 1 ? 2.6 : 1.35, 'music');
          if (i % 3 === 0) playSleighGlint(0.022, delay, 'music');
        });
        break;
      }
      default:
        break;
    }
  }

  /**
   * Sync soundtrack mood, layers, and automatic bell detection from game snapshot.
   */
  function syncState(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return;
    const nextScreen = snapshot.screen || 'title';
    const nextLevelIndex = snapshot.levelIndex ?? 0;
    const nextEchoCount = Array.isArray(snapshot.echoes) ? snapshot.echoes.length : (snapshot.echoCount ?? 0);
    const nextMelody = Array.isArray(snapshot.melody) ? snapshot.melody : [];
    const nextMelodyProgress = Number.isInteger(snapshot.melodyProgress) ? snapshot.melodyProgress : 0;
    const nextIsChoir = nextMelody.length > 0 || snapshot.levelId === 'echo-choir';
    const nextTurn = Number(snapshot.turn ?? 0);
    const nextBells = Array.isArray(snapshot.bells) ? snapshot.bells : [];

    const nextActorCoords = new Map();
    if (snapshot.player) {
      nextActorCoords.set('player', `${snapshot.player.x},${snapshot.player.y}`);
    }
    if (Array.isArray(snapshot.echoes)) {
      snapshot.echoes.forEach((echo, idx) => {
        nextActorCoords.set(String(echo.id ?? `echo-${idx}`), `${echo.x},${echo.y}`);
      });
    }

    if (nextLevelIndex !== prevLevelIndex) {
      prevLevelIndex = nextLevelIndex;
      prevMelodyProgress = nextMelodyProgress;
      prevTurnForBells = nextTurn;
      prevBellActors = nextActorCoords;
    } else {
      if (nextScreen === 'playing' && nextBells.length > 0 && nextTurn > prevTurnForBells) {
        const bellAtCoord = new Map(nextBells.map((b) => [`${b.x},${b.y}`, b]));
        const rungNotes = new Set();
        for (const [id, coord] of nextActorCoords.entries()) {
          const prevCoord = prevBellActors.get(id);
          if (prevCoord !== undefined && prevCoord !== coord) {
            const bell = bellAtCoord.get(coord);
            if (bell) {
              const note = String(bell.note || bell.id).toUpperCase();
              if (!rungNotes.has(note)) {
                rungNotes.add(note);
                playBellNote(note, id !== 'player');
              }
            }
          }
        }
      }
      prevTurnForBells = nextTurn;
      prevBellActors = nextActorCoords;

      if (nextIsChoir && nextMelodyProgress !== prevMelodyProgress) {
        if (nextMelody.length > 0 && nextMelodyProgress >= nextMelody.length && prevMelodyProgress < nextMelody.length) {
          play('melodyComplete');
        } else if (nextMelodyProgress < prevMelodyProgress && prevMelodyProgress > 0 && nextTurn > 0) {
          play('melodyReset');
        }
        prevMelodyProgress = nextMelodyProgress;
      }
    }

    if (nextScreen === 'levelComplete' && prevScreen !== 'levelComplete' && nextIsChoir) {
      play('choirComplete');
    }

    prevScreen = nextScreen;
    scene = nextScreen;
    echoCount = nextEchoCount;
    isChoirLevel = nextIsChoir;

    applyGainTargets(0.18);
  }

  function setMuted(value) {
    muted = Boolean(value);
    saveBool(MUTE_KEY, muted);
    applyGainTargets(0.05);
  }

  function setMusicMuted(value) {
    musicMuted = Boolean(value);
    saveBool(MUSIC_MUTE_KEY, musicMuted);
    applyGainTargets(0.08);
  }

  function setSfxMuted(value) {
    sfxMuted = Boolean(value);
    saveBool(SFX_MUTE_KEY, sfxMuted);
    applyGainTargets(0.04);
  }

  function setMusicVolume(value) {
    musicVolume = Math.max(0, Math.min(1, Number(value) || 0));
    saveNumber(MUSIC_VOL_KEY, musicVolume);
    applyGainTargets(0.06);
  }

  function setSfxVolume(value) {
    sfxVolume = Math.max(0, Math.min(1, Number(value) || 0));
    saveNumber(SFX_VOL_KEY, sfxVolume);
    applyGainTargets(0.06);
  }

  function setSpeechDucking(active) {
    speechDucking = Boolean(active);
    applyGainTargets(speechDucking ? 0.08 : 0.28);
  }

  function unlock() {
    ensureContext();
    applyGainTargets(0.08);
    if (!musicTimer && musicRunning) startAmbient();
  }

  const onFirstGesture = () => {
    unlock();
    window.removeEventListener('pointerdown', onFirstGesture);
    window.removeEventListener('keydown', onFirstGesture);
  };
  window.addEventListener('pointerdown', onFirstGesture, { passive: true });
  window.addEventListener('keydown', onFirstGesture, { passive: true });

  const controller = {
    play,
    syncState,
    unlock,
    setMuted,
    isMuted: () => muted,
    toggleMute() { setMuted(!muted); return muted; },
    setMusicMuted,
    isMusicMuted: () => musicMuted,
    toggleMusic() { setMusicMuted(!musicMuted); return musicMuted; },
    setSfxMuted,
    isSfxMuted: () => sfxMuted,
    toggleSfx() { setSfxMuted(!sfxMuted); return sfxMuted; },
    setMusicVolume,
    getMusicVolume: () => musicVolume,
    setSfxVolume,
    getSfxVolume: () => sfxVolume,
    setSpeechDucking,
    startAmbient,
    stopAmbient,
    destroy() {
      destroyed = true;
      stopAmbient();
      if (duckTimer) {
        window.clearTimeout(duckTimer);
        duckTimer = null;
      }
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      if (windSource) {
        try { windSource.stop(); } catch { /* ignore */ }
        windSource = null;
      }
      if (activeAudioInstance === controller) {
        activeAudioInstance = null;
      }
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
        master = null;
        musicGain = null;
        musicFilter = null;
        sfxGain = null;
        reverbNode = null;
        reverbReturn = null;
        windGain = null;
      }
    },
  };

  activeAudioInstance = controller;
  return controller;
}
