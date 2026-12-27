/**
 * Echoes of Christmas — Audio Engine
 *
 * Uses the user's exact uploaded orchestral Christmas track as the sole
 * continuous background music:
 *   `./audio/uploaded_media_1798174476440.mp3`
 *
 * Procedural music loops and wind ambience have been removed so nothing
 * competes with the real soundtrack. Web Audio with warm hall reverb is used
 * strictly for independent Sound Effects (C/G/E bells, snow footsteps, plates,
 * lanterns, gates, rewind, and completion chimes).
 */

export const BACKGROUND_MUSIC_URL = './audio/uploaded_media_1798174476440.mp3';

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

const GLOBAL_AUDIO_KEY = '__ECHOES_ACTIVE_AUDIO__';
let activeAudioInstance = null;

export function getActiveAudio() {
  return activeAudioInstance || (typeof globalThis !== 'undefined' ? globalThis[GLOBAL_AUDIO_KEY] || null : null);
}

const BELL_FREQUENCIES = Object.freeze({
  C: 523.25,
  D: 587.33,
  E: 659.25,
  F: 698.46,
  G: 783.99,
  A: 880.00,
  B: 987.77,
});

export function createAudio(options = {}) {
  // Ensure only one background music controller can ever stay alive (e.g. HMR or remount).
  const previous = getActiveAudio();
  if (previous && typeof previous.destroy === 'function') {
    try { previous.destroy(); } catch { /* ignore */ }
  }

  const musicUrl = options.musicUrl || BACKGROUND_MUSIC_URL;
  const fadeDurationMs = Number.isFinite(Number(options.fadeMs))
    ? Math.max(0, Number(options.fadeMs))
    : 180;

  // Web Audio graph strictly for independent Sound Effects + warm hall reverb
  let ctx = null;
  let master = null;
  let sfxGain = null;
  let reverbNode = null;
  let reverbReturn = null;
  let noiseBuffer = null;

  // Single HTMLAudioElement for continuous uploaded background music
  let bgmEl = null;
  let fadeTimer = null;
  let currentFadeTarget = null;
  let currentFadePauseAtZero = false;
  let bgmPlayToken = 0;
  let duckTimer = null;
  let musicWanted = false;
  let userUnlocked = false;
  let musicTempDuck = false;
  let speechDucking = false;
  let destroyed = false;

  let muted = Boolean(options.muted ?? loadBool(MUTE_KEY, false));
  let musicMuted = Boolean(options.musicMuted ?? loadBool(MUSIC_MUTE_KEY, false));
  let sfxMuted = Boolean(options.sfxMuted ?? loadBool(SFX_MUTE_KEY, false));
  let musicVolume = options.musicVolume ?? loadNumber(MUSIC_VOL_KEY, 0.65);
  let sfxVolume = options.sfxVolume ?? loadNumber(SFX_VOL_KEY, 0.85);

  // Scene & transition tracking
  let scene = 'title';
  let isChoirLevel = false;
  let prevMelodyProgress = 0;
  let prevLevelIndex = -1;
  let prevScreen = 'title';
  let prevTurnForBells = 0;
  let prevBellActors = new Map();

  const lastBellTimeByNote = new Map();
  const bellPlayedNotesForTurn = new Set();
  let lastCelebrationAudioAt = -Infinity;

  function computeMusicTargetVolume() {
    if (destroyed || muted || musicMuted) return 0;
    let scale = 1.0;
    if (speechDucking) scale = 0.24;
    else if (musicTempDuck) scale = 0.35;
    else if (scene === 'paused') scale = 0.30;
    else if (scene === 'levelComplete') scale = 0.55;
    else if (scene === 'title') scale = 0.85;
    return Math.max(0, Math.min(1, musicVolume * scale));
  }

  function ensureBgmElement() {
    if (destroyed || bgmEl) return bgmEl;
    if (typeof Audio !== 'function') return null;
    try {
      const el = new Audio(musicUrl);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      if ('playsInline' in el) el.playsInline = true;
      bgmEl = el;
      return bgmEl;
    } catch {
      return null;
    }
  }

  function stopAndSilenceBgm() {
    bgmPlayToken += 1;
    if (fadeTimer) {
      window.clearInterval(fadeTimer);
      fadeTimer = null;
    }
    currentFadeTarget = null;
    currentFadePauseAtZero = false;
    if (bgmEl) {
      try { bgmEl.volume = 0; } catch { /* ignore read-only volume */ }
      try { bgmEl.muted = true; } catch { /* ignore */ }
      try { bgmEl.pause(); } catch { /* ignore */ }
    }
  }

  function fadeBgmTo(targetVol, pauseAtZero = false) {
    if (!bgmEl) return;
    const clampedTarget = Math.max(0, Math.min(1, targetVol));
    if (
      fadeTimer
      && currentFadeTarget !== null
      && Math.abs(currentFadeTarget - clampedTarget) < 0.005
      && (!pauseAtZero || currentFadePauseAtZero)
    ) {
      return;
    }
    if (fadeTimer) {
      window.clearInterval(fadeTimer);
      fadeTimer = null;
    }

    if (pauseAtZero && clampedTarget === 0 && fadeDurationMs === 0) {
      stopAndSilenceBgm();
      return;
    }

    if (Math.abs(bgmEl.volume - clampedTarget) < 0.015) {
      if (pauseAtZero && clampedTarget === 0) {
        stopAndSilenceBgm();
      } else {
        try { bgmEl.volume = clampedTarget; } catch { /* ignore */ }
        currentFadeTarget = null;
        currentFadePauseAtZero = false;
      }
      return;
    }

    // Detect read-only volume (e.g. iOS Safari) so Music Off pauses right away.
    const startVol = Number.isFinite(bgmEl.volume) ? bgmEl.volume : clampedTarget;
    if (pauseAtZero && clampedTarget === 0) {
      try {
        const probe = Math.max(0, startVol - 0.02);
        bgmEl.volume = probe;
        if (Math.abs(bgmEl.volume - startVol) < 0.005) {
          stopAndSilenceBgm();
          return;
        }
        bgmEl.volume = startVol;
      } catch {
        stopAndSilenceBgm();
        return;
      }
    }

    currentFadeTarget = clampedTarget;
    currentFadePauseAtZero = Boolean(pauseAtZero && clampedTarget === 0);
    const stepMs = 30;
    const steps = Math.max(1, Math.round(fadeDurationMs / stepMs));
    let tick = 0;

    fadeTimer = window.setInterval(() => {
      if (!bgmEl || destroyed) {
        if (fadeTimer) window.clearInterval(fadeTimer);
        fadeTimer = null;
        currentFadeTarget = null;
        currentFadePauseAtZero = false;
        return;
      }
      tick += 1;
      const t = Math.min(1, tick / steps);
      try {
        bgmEl.volume = Math.max(0, Math.min(1, startVol + (clampedTarget - startVol) * t));
      } catch { /* ignore read-only volume */ }
      if (t >= 1) {
        window.clearInterval(fadeTimer);
        fadeTimer = null;
        const shouldPause = currentFadePauseAtZero;
        currentFadeTarget = null;
        currentFadePauseAtZero = false;
        if (shouldPause) {
          stopAndSilenceBgm();
        }
      }
    }, stepMs);
  }

  function syncBgmPlayback() {
    const shouldStop = destroyed || !musicWanted || muted || musicMuted;
    if (shouldStop) {
      bgmPlayToken += 1;
      if (bgmEl) {
        if (!bgmEl.paused) {
          fadeBgmTo(0, true);
        } else {
          stopAndSilenceBgm();
        }
      }
      return;
    }

    if (!userUnlocked) return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const el = ensureBgmElement();
    if (!el) return;
    try { el.muted = false; } catch { /* ignore */ }
    const target = computeMusicTargetVolume();
    if (el.paused) {
      const token = ++bgmPlayToken;
      try {
        const p = el.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (token !== bgmPlayToken || destroyed || !musicWanted || muted || musicMuted) {
              stopAndSilenceBgm();
            }
          }).catch(() => {
            // Browser blocked autoplay; will retry cleanly on next user gesture.
          });
        }
      } catch { /* ignore */ }
    }
    fadeBgmTo(target, false);
  }

  function applyGainTargets() {
    if (ctx && master && sfxGain) {
      const now = ctx.currentTime;
      master.gain.setTargetAtTime(muted ? 0 : 0.90, now, 0.04);
      sfxGain.gain.setTargetAtTime(muted || sfxMuted ? 0 : sfxVolume * 0.78, now, 0.04);
    }
    syncBgmPlayback();
  }

  function buildNoiseBuffer() {
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * 1.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.045 * white) / 1.045;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    noiseBuffer = buf;
  }

  function buildReverbImpulse() {
    if (!ctx || typeof ctx.createConvolver !== 'function') return null;
    try {
      const duration = 2.0;
      const len = Math.floor(ctx.sampleRate * duration);
      const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          const decay = Math.pow(1 - i / len, 2.8);
          data[i] = (Math.random() * 2 - 1) * decay * 0.5;
        }
      }
      const convolver = ctx.createConvolver();
      convolver.buffer = impulse;
      return convolver;
    } catch {
      return null;
    }
  }

  const ensureContext = () => {
    if (destroyed) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.90;
      master.connect(ctx.destination);

      reverbNode = buildReverbImpulse();
      if (reverbNode) {
        reverbReturn = ctx.createGain();
        reverbReturn.gain.value = 0.34;
        reverbNode.connect(reverbReturn);
        reverbReturn.connect(master);
      }

      sfxGain = ctx.createGain();
      sfxGain.gain.value = muted || sfxMuted ? 0 : sfxVolume * 0.78;
      sfxGain.connect(master);
      if (reverbNode) sfxGain.connect(reverbNode);

      buildNoiseBuffer();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  function duckMusic(durationMs = 1800) {
    musicTempDuck = true;
    syncBgmPlayback();
    if (duckTimer) window.clearTimeout(duckTimer);
    duckTimer = window.setTimeout(() => {
      duckTimer = null;
      musicTempDuck = false;
      syncBgmPlayback();
    }, durationMs);
  }

  function playTone(freq, {
    duration = 0.45,
    type = 'sine',
    gain = 0.14,
    delay = 0,
    detune = 0,
    attack = 0.012,
  } = {}) {
    const c = ensureContext();
    if (!c || muted || sfxMuted || destroyed || !sfxGain) return;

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
    env.connect(sfxGain);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function playFeltPiano(freq, delay = 0, gain = 0.08, duration = 1.6) {
    playTone(freq, { type: 'triangle', gain, delay, duration, attack: 0.016 });
    playTone(freq, { type: 'sine', gain: gain * 0.7, delay, duration: duration * 1.1, attack: 0.02, detune: 2 });
    playTone(freq * 2, { type: 'sine', gain: gain * 0.16, delay, duration: duration * 0.5, attack: 0.012 });
  }

  function playCelesta(freq, delay = 0, gain = 0.10, duration = 1.2) {
    playTone(freq, { type: 'sine', gain, delay, duration, attack: 0.009 });
    playTone(freq * 2, { type: 'sine', gain: gain * 0.30, delay, duration: duration * 0.65, attack: 0.006, detune: 3 });
    playTone(freq * 3.01, { type: 'triangle', gain: gain * 0.08, delay, duration: duration * 0.32, attack: 0.004 });
  }

  function playSleighGlint(gain = 0.024, delay = 0) {
    const c = ensureContext();
    if (!c || muted || sfxMuted || destroyed || !noiseBuffer || !sfxGain) return;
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
    env.connect(sfxGain);
    src.start(start);
    src.stop(start + 0.16);
  }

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
      playCelesta(1568, 0.01, 0.016, 0.25);
    }
  }

  function playBellNote(note, isEcho = false) {
    const key = String(note || 'C').toUpperCase();
    const freq = BELL_FREQUENCIES[key] || BELL_FREQUENCIES.C;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastBellTimeByNote.get(key) ?? -Infinity;
    if (now - prev < 100) return;
    lastBellTimeByNote.set(key, now);
    bellPlayedNotesForTurn.add(key);

    const vol = isEcho ? 0.14 : 0.16;
    playTone(freq, { type: 'sine', gain: vol, duration: 1.85, attack: 0.006 });
    playTone(freq * 2.0, { type: 'sine', gain: vol * 0.42, duration: 1.15, attack: 0.005, detune: 2 });
    playTone(freq * 2.756, { type: 'sine', gain: vol * 0.16, duration: 0.72, attack: 0.004 });
    playTone(freq * 4.07, { type: 'sine', gain: vol * 0.07, duration: 0.36, attack: 0.003 });
    playSleighGlint(isEcho ? 0.018 : 0.012, 0.01);
  }

  function startAmbient() {
    musicWanted = true;
    syncBgmPlayback();
  }

  function stopAmbient() {
    musicWanted = false;
    bgmPlayToken += 1;
    if (bgmEl) {
      if (!bgmEl.paused) fadeBgmTo(0, true);
      else stopAndSilenceBgm();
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
        playFeltPiano(523.25, 0, 0.038, 0.45);
        break;
      case 'blocked':
        playTone(125, { type: 'triangle', gain: 0.085, duration: 0.12 });
        break;
      case 'uiClick':
        playCelesta(783.99, 0, 0.055, 0.22);
        break;
      case 'plateOn':
        playTone(196.0, { type: 'triangle', gain: 0.08, duration: 0.18 });
        playCelesta(523.25, 0.02, 0.10, 0.65);
        playCelesta(659.25, 0.07, 0.085, 0.72);
        break;
      case 'plateOff':
        playTone(392.0, { type: 'sine', gain: 0.05, duration: 0.24 });
        break;
      case 'lanternOn':
        playCelesta(659.25, 0, 0.10, 0.75);
        playCelesta(783.99, 0.06, 0.095, 0.85);
        playCelesta(1046.5, 0.12, 0.09, 1.05);
        playSleighGlint(0.02, 0.04);
        break;
      case 'gateOpen':
        playTone(196.0, { type: 'triangle', gain: 0.11, duration: 0.42 });
        playFeltPiano(392.0, 0.04, 0.09, 1.0);
        playCelesta(523.25, 0.08, 0.10, 0.9);
        playCelesta(659.25, 0.14, 0.095, 1.0);
        playCelesta(783.99, 0.20, 0.09, 1.2);
        playSleighGlint(0.024, 0.12);
        break;
      case 'gateClose':
        playTone(220.0, { type: 'triangle', gain: 0.08, duration: 0.26 });
        playTone(164.81, { type: 'sine', gain: 0.065, duration: 0.30 });
        break;
      case 'bell':
      case 'bellRung':
        playBellNote(payload.note, (payload.actor ?? 0) > 0 || Boolean(payload.isEcho));
        break;
      case 'melodyComplete': {
        duckMusic(2200);
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, i) => playCelesta(n, i * 0.10, 0.12, 1.45));
        playSleighGlint(0.03, 0.28);
        break;
      }
      case 'melodyReset':
        playFeltPiano(392.0, 0, 0.065, 0.42);
        playFeltPiano(329.63, 0.10, 0.055, 0.48);
        break;
      case 'rewind':
      case 'echoSpawn': {
        const notes = [1046.5, 880.0, 783.99, 659.25, 783.99, 1046.5];
        notes.forEach((n, i) => playCelesta(n, i * 0.048, 0.085, 0.85));
        playSleighGlint(0.022, 0.10);
        break;
      }
      case 'restart':
        playFeltPiano(493.88, 0, 0.07, 0.55);
        playFeltPiano(392.0, 0.09, 0.065, 0.65);
        break;
      case 'levelComplete':
      case 'choirComplete': {
        if (now - lastCelebrationAudioAt < 650) break;
        lastCelebrationAudioAt = now;
        duckMusic(2600);
        const notes = isChoirLevel || eventName === 'choirComplete'
          ? [523.25, 783.99, 659.25, 783.99, 1046.5]
          : [523.25, 659.25, 783.99, 1046.5, 1318.51];
        notes.forEach((n, i) => playCelesta(n, i * 0.12, 0.115, 1.45));
        playSleighGlint(0.026, 0.30);
        break;
      }
      case 'victory': {
        if (now - lastCelebrationAudioAt < 650) break;
        lastCelebrationAudioAt = now;
        // Let the uploaded Christmas soundtrack keep shining behind a short joyful chime
        duckMusic(3200);
        const sparkle = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
        sparkle.forEach((n, i) => playCelesta(n, i * 0.11, 0.11, 1.8));
        playSleighGlint(0.03, 0.25);
        playSleighGlint(0.024, 0.55);
        break;
      }
      default:
        break;
    }
  }

  function syncState(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return;
    const nextScreen = snapshot.screen || 'title';
    const nextLevelIndex = snapshot.levelIndex ?? 0;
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
      bellPlayedNotesForTurn.clear();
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
              if (!rungNotes.has(note) && !bellPlayedNotesForTurn.has(note)) {
                rungNotes.add(note);
                playBellNote(note, id !== 'player');
              }
            }
          }
        }
      }
      if (nextTurn !== prevTurnForBells) {
        bellPlayedNotesForTurn.clear();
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
    isChoirLevel = nextIsChoir;

    applyGainTargets();
  }

  function setMuted(value) {
    muted = Boolean(value);
    saveBool(MUTE_KEY, muted);
    applyGainTargets();
  }

  function setMusicMuted(value) {
    musicMuted = Boolean(value);
    saveBool(MUSIC_MUTE_KEY, musicMuted);
    applyGainTargets();
  }

  function setSfxMuted(value) {
    sfxMuted = Boolean(value);
    saveBool(SFX_MUTE_KEY, sfxMuted);
    applyGainTargets();
  }

  function setMusicVolume(value) {
    musicVolume = Math.max(0, Math.min(1, Number(value) || 0));
    saveNumber(MUSIC_VOL_KEY, musicVolume);
    syncBgmPlayback();
  }

  function setSfxVolume(value) {
    sfxVolume = Math.max(0, Math.min(1, Number(value) || 0));
    saveNumber(SFX_VOL_KEY, sfxVolume);
    applyGainTargets();
  }

  function setSpeechDucking(active) {
    const next = Boolean(active);
    if (speechDucking === next) return;
    speechDucking = next;
    syncBgmPlayback();
  }

  function unlock() {
    userUnlocked = true;
    ensureContext();
    applyGainTargets();
  }

  const onFirstGesture = () => {
    unlock();
    window.removeEventListener('pointerdown', onFirstGesture);
    window.removeEventListener('keydown', onFirstGesture);
  };
  const onVisibilityChange = () => {
    if (destroyed || !bgmEl) return;
    if (document.hidden) {
      fadeBgmTo(0, true);
    } else if (musicWanted && userUnlocked && !muted && !musicMuted) {
      syncBgmPlayback();
    }
  };
  const onPageHide = () => {
    if (bgmEl && !bgmEl.paused) {
      try { bgmEl.pause(); } catch { /* ignore */ }
    }
  };
  window.addEventListener('pointerdown', onFirstGesture, { passive: true });
  window.addEventListener('keydown', onFirstGesture, { passive: true });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  window.addEventListener('pagehide', onPageHide);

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
    isSpeechDucking: () => speechDucking,
    getMusicTargetVolume: () => computeMusicTargetVolume(),
    getMusicUrl: () => musicUrl,
    isMusicPlaying: () => Boolean(bgmEl && !bgmEl.paused),
    startAmbient,
    stopAmbient,
    destroy() {
      destroyed = true;
      musicWanted = false;
      speechDucking = false;
      musicTempDuck = false;
      bgmPlayToken += 1;
      currentFadeTarget = null;
      currentFadePauseAtZero = false;
      if (fadeTimer) { window.clearInterval(fadeTimer); fadeTimer = null; }
      if (duckTimer) { window.clearTimeout(duckTimer); duckTimer = null; }
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      window.removeEventListener('pagehide', onPageHide);
      if (bgmEl) {
        try {
          bgmEl.muted = true;
          bgmEl.volume = 0;
          bgmEl.pause();
          bgmEl.src = '';
        } catch { /* ignore */ }
        bgmEl = null;
      }
      if (activeAudioInstance === controller) {
        activeAudioInstance = null;
      }
      if (typeof globalThis !== 'undefined' && globalThis[GLOBAL_AUDIO_KEY] === controller) {
        globalThis[GLOBAL_AUDIO_KEY] = null;
      }
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
        master = null;
        sfxGain = null;
        reverbNode = null;
        reverbReturn = null;
      }
    },
  };

  activeAudioInstance = controller;
  if (typeof globalThis !== 'undefined') {
    globalThis[GLOBAL_AUDIO_KEY] = controller;
  }
  return controller;
}
