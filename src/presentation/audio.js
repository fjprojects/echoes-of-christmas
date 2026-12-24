/**
 * Echoes of Christmas — Original Procedural Soundtrack & Web Audio Engine
 *
 * Original composition ("Mistlewick Nocturne") synthesized entirely with the
 * Web Audio API — zero external recordings, zero copyrighted melodies, zero
 * heavy libraries.
 *
 * Features:
 *   - Separate Music & Sound Effects volume buses with smooth fade ramps.
 *   - Adaptive layering: peaceful intro → echo arpeggios → warm bass & shimmer.
 *   - Echo Choir mode: bell-friendly C-major bed that harmonizes with C / G / E.
 *   - Gentle transitions between Title, Gameplay, Pause, Level Complete, and Victory.
 *   - Single active controller registry so UI controls never spawn duplicate audio.
 */

const MUTE_KEY = 'echoes-of-christmas-muted';
const MUSIC_MUTE_KEY = 'echoes-of-christmas-music-muted';
const SFX_MUTE_KEY = 'echoes-of-christmas-sfx-muted';

function loadPref(key, sessionFallback = false) {
  try {
    const sess = typeof window !== 'undefined' ? window.sessionStorage?.getItem(key) : null;
    if (sess === '1') return true;
    if (sess === '0') return false;
    if (sessionFallback) return false;
    const local = typeof window !== 'undefined' ? window.localStorage?.getItem(key) : null;
    return local === '1';
  } catch {
    return false;
  }
}

function savePref(key, value) {
  const flag = value ? '1' : '0';
  try {
    window.sessionStorage?.setItem(key, flag);
  } catch { /* ignore */ }
  try {
    window.localStorage?.setItem(key, flag);
  } catch { /* ignore */ }
}

// Single active instance reference so UI controls share the one AudioContext.
let activeAudioInstance = null;

export function getActiveAudio() {
  return activeAudioInstance;
}

// Original 32-step winter theme in C major / A minor (~74 BPM eighth-note grid).
// 4 chords × 8 steps each: Cadd9 → Am7 → Fmaj7 → G6 (loops seamlessly back to C).
const CHORD_PROG = Object.freeze([
  { step: 0, pad: [261.63, 329.63, 392.00, 493.88], bass: 130.81, arp: [523.25, 659.25, 783.99, 659.25] }, // Cmaj7
  { step: 8, pad: [220.00, 261.63, 329.63, 392.00], bass: 110.00, arp: [440.00, 523.25, 659.25, 523.25] }, // Am7
  { step: 16, pad: [174.61, 220.00, 261.63, 329.63], bass: 87.31, arp: [349.23, 440.00, 523.25, 659.25] }, // Fmaj7
  { step: 24, pad: [196.00, 246.94, 293.66, 392.00], bass: 98.00, arp: [392.00, 493.88, 587.33, 659.25] }, // G6
]);

// Gentle original music-box melody (null = soft breathing rest).
const MELODY_MAIN = Object.freeze([
  659.25, null, 783.99, null, 1046.50, null, 987.77, 783.99,
  659.25, null, 587.33, null, 523.25, null, null, 659.25,
  698.46, null, 880.00, null, 783.99, null, 659.25, null,
  587.33, null, 659.25, 783.99, 659.25, null, 587.33, null,
]);

// Quieter bell-friendly melody variant used during The Echo Choir so C / G / E stand out.
const MELODY_CHOIR = Object.freeze([
  523.25, null, null, null, 659.25, null, null, null,
  null, null, 783.99, null, null, null, 659.25, null,
  523.25, null, null, null, 440.00, null, null, null,
  392.00, null, null, 493.88, null, null, null, null,
]);

const BELL_FREQUENCIES = Object.freeze({
  C: 523.25, // C5
  D: 587.33,
  E: 659.25, // E5
  F: 698.46,
  G: 783.99, // G5
  A: 880.00,
  B: 987.77,
});

const STEP_MS = 405; // ~74 BPM eighth-note pulse

export function createAudio(options = {}) {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let musicFilter = null;
  let sfxGain = null;
  let noiseBuffer = null;

  const initialMasterMute = options.muted ?? loadPref(MUTE_KEY);
  let muted = Boolean(initialMasterMute);
  let musicMuted = Boolean(options.musicMuted ?? loadPref(MUSIC_MUTE_KEY, true));
  let sfxMuted = Boolean(options.sfxMuted ?? loadPref(SFX_MUTE_KEY, true));

  let musicTimer = null;
  let musicStep = 0;
  let musicRunning = false;
  let duckTimer = null;
  let destroyed = false;

  // Adaptive scene parameters
  let scene = 'title'; // 'title' | 'playing' | 'paused' | 'levelComplete' | 'victory'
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
    if (speechDucking) return 0.08;
    if (scene === 'paused') return 0.14;
    if (scene === 'levelComplete' || scene === 'victory') return 0.18;
    if (scene === 'levelSelect') return 0.40;
    if (scene === 'title') return 0.30; // Quiet magical opening story
    return 0.42;
  }

  function computeFilterFreq() {
    if (scene === 'paused') return 720;
    if (scene === 'title') return 2050;
    if (scene === 'levelSelect') return 3150;
    if (scene === 'victory') return 4200;
    return isChoirLevel ? 2900 : 2700;
  }

  function applyGainTargets(timeConstant = 0.12) {
    if (!ctx || !master || !musicGain || !sfxGain || !musicFilter) return;
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(muted ? 0 : 0.78, now, 0.04);
    musicGain.gain.setTargetAtTime(computeMusicTargetGain(), now, timeConstant);
    sfxGain.gain.setTargetAtTime(muted || sfxMuted ? 0 : 0.62, now, 0.03);
    musicFilter.frequency.setTargetAtTime(computeFilterFreq(), now, 0.22);
  }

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

  const ensureContext = () => {
    if (destroyed) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.78;
      master.connect(ctx.destination);

      musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.value = computeFilterFreq();
      musicFilter.Q.value = 0.6;

      musicGain = ctx.createGain();
      musicGain.gain.value = computeMusicTargetGain();
      musicFilter.connect(musicGain);
      musicGain.connect(master);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = muted || sfxMuted ? 0 : 0.62;
      sfxGain.connect(master);

      buildNoiseBuffer();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  function duckMusic(durationMs = 1800) {
    if (!ctx || !musicGain || muted || musicMuted) return;
    musicGain.gain.setTargetAtTime(0.11, ctx.currentTime, 0.08);
    if (duckTimer) window.clearTimeout(duckTimer);
    duckTimer = window.setTimeout(() => {
      duckTimer = null;
      applyGainTargets(0.35);
    }, durationMs);
  }

  function playTone(freq, {
    duration = 0.35,
    type = 'sine',
    gain = 0.16,
    delay = 0,
    detune = 0,
    attack = 0.01,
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
    osc.stop(start + duration + 0.04);
  }

  /** Soft music-box / celesta note with delicate crystalline overtone. */
  function playCelesta(freq, delay = 0, gain = 0.12, duration = 0.85, bus = 'sfx') {
    playTone(freq, { type: 'sine', gain, delay, duration, attack: 0.01, bus });
    playTone(freq * 2, { type: 'triangle', gain: gain * 0.22, delay, duration: duration * 0.48, attack: 0.006, bus });
  }

  /** Warm soft string-pad chord with slow swell and gentle release. */
  function playPadChord(freqs, duration = 3.6, gain = 0.030) {
    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      playTone(f, {
        type: 'triangle',
        gain,
        duration,
        attack: 0.55,
        detune: (i % 2 === 0 ? -4 : 4),
        bus: 'music',
      });
    }
  }

  function playSnowStep(isEcho = false) {
    const c = ensureContext();
    if (!c || muted || sfxMuted || !sfxGain || !noiseBuffer) return;
    const start = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isEcho ? 2400 : 1200 + Math.random() * 260;
    filter.Q.value = isEcho ? 3.2 : 1.8;

    const env = c.createGain();
    const peak = isEcho ? 0.042 : 0.085;
    env.gain.setValueAtTime(0.001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, start + 0.085);

    src.connect(filter);
    filter.connect(env);
    env.connect(sfxGain);
    src.start(start);
    src.stop(start + 0.1);
  }

  /** Soft, magical Christmas bell chime with 60ms same-note duplicate guard. */
  function playBellNote(note, isEcho = false) {
    const key = String(note || 'C').toUpperCase();
    const freq = BELL_FREQUENCIES[key] || BELL_FREQUENCIES.C;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastBellTimeByNote.get(key) ?? -Infinity;
    if (now - prev < 60) return;
    lastBellTimeByNote.set(key, now);

    const vol = isEcho ? 0.13 : 0.15;
    playTone(freq, { type: 'sine', gain: vol, duration: 1.15, attack: 0.008, bus: 'sfx' });
    playTone(freq * 2, { type: 'triangle', gain: vol * 0.28, duration: 0.58, attack: 0.006, bus: 'sfx' });
    playTone(freq * 3, { type: 'sine', gain: vol * 0.09, duration: 0.36, attack: 0.005, bus: 'sfx' });
  }

  /** Delicate soft sleigh-bell glint on the music bus for winter atmosphere. */
  function playSleighGlint(gain = 0.018) {
    const c = ensureContext();
    if (!c || muted || musicMuted || !musicFilter || !noiseBuffer) return;
    const start = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5400;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
    src.connect(hp);
    hp.connect(env);
    env.connect(musicFilter);
    src.start(start);
    src.stop(start + 0.12);
  }

  /** One scheduler tick of the original adaptive Christmas soundtrack. */
  function tickMusic() {
    if (destroyed || muted || musicMuted || !ctx || ctx.state !== 'running') return;
    if (scene === 'victory') return; // Victory plays its own special theme.

    const stepIdx = musicStep % 32;
    const chord = CHORD_PROG[Math.floor(stepIdx / 8)];

    // Layer 0 (always): Warm winter string pad on every chord change
    if (stepIdx % 8 === 0) {
      playPadChord(chord.pad, 3.85, scene === 'paused' ? 0.022 : 0.032);
    }

    // Layer 0 (always): Gentle celesta lead melody (sparser during Echo Choir)
    const melodyLine = isChoirLevel ? MELODY_CHOIR : MELODY_MAIN;
    const note = melodyLine[stepIdx];
    if (note && scene !== 'levelComplete') {
      playCelesta(note, 0, isChoirLevel ? 0.055 : 0.072, 1.35, 'music');
    }

    // Welcoming winter shimmer on Level Select
    if (scene === 'levelSelect' && stepIdx % 4 === 2) {
      playCelesta(chord.arp[Math.floor((stepIdx % 8) / 2)], 0, 0.028, 0.85, 'music');
      if (stepIdx % 8 === 2) playSleighGlint(0.014);
    }

    // Layer 1 (1+ Echo): Delicate harp-like arpeggio counter-voice
    if (echoCount >= 1 && scene === 'playing' && stepIdx % 2 === 1) {
      const arpNote = chord.arp[Math.floor((stepIdx % 8) / 2)];
      playCelesta(arpNote, 0, isChoirLevel ? 0.022 : 0.036, 0.72, 'music');
    }

    // Layer 2 (2+ Echoes): Warm cello bass undertone, frosty shimmer & sleigh glint
    if (echoCount >= 2 && scene === 'playing') {
      if (stepIdx % 8 === 0 || stepIdx % 8 === 4) {
        playTone(chord.bass, {
          type: 'sine',
          gain: 0.068,
          duration: 1.9,
          attack: 0.14,
          bus: 'music',
        });
      }
      if (stepIdx % 8 === 6) {
        playCelesta(chord.pad[3] * 2, 0, 0.024, 1.5, 'music');
      }
      if (stepIdx % 8 === 2 || stepIdx % 8 === 6) {
        playSleighGlint(0.016);
      }
    }

    musicStep = (musicStep + 1) % 32;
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
        playCelesta(587.33, 0, 0.05, 0.24, 'sfx');
        break;
      case 'blocked':
        playTone(135, { type: 'triangle', gain: 0.095, duration: 0.12, bus: 'sfx' });
        break;
      case 'uiClick':
        playCelesta(783.99, 0, 0.065, 0.18, 'sfx');
        break;
      case 'plateOn':
        playCelesta(523.25, 0, 0.11, 0.55, 'sfx');
        playCelesta(659.25, 0.05, 0.09, 0.65, 'sfx');
        break;
      case 'plateOff':
        playTone(392.0, { type: 'sine', gain: 0.06, duration: 0.22, bus: 'sfx' });
        break;
      case 'gateOpen':
        playTone(293.66, { type: 'triangle', gain: 0.10, duration: 0.35, bus: 'sfx' });
        playCelesta(440.0, 0.04, 0.10, 0.65, 'sfx');
        playCelesta(587.33, 0.1, 0.08, 0.72, 'sfx');
        break;
      case 'gateClose':
        playTone(220.0, { type: 'triangle', gain: 0.085, duration: 0.26, bus: 'sfx' });
        playTone(164.81, { type: 'sine', gain: 0.07, duration: 0.3, bus: 'sfx' });
        break;
      case 'bell':
      case 'bellRung':
        playBellNote(payload.note, (payload.actor ?? 0) > 0 || Boolean(payload.isEcho));
        break;
      case 'melodyComplete': {
        duckMusic(1800);
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, i) => playCelesta(n, i * 0.09, 0.11, 1.15, 'sfx'));
        break;
      }
      case 'melodyReset':
        playTone(440.0, { type: 'sine', gain: 0.075, duration: 0.22, bus: 'sfx' });
        playTone(349.23, { type: 'sine', gain: 0.065, delay: 0.08, duration: 0.28, bus: 'sfx' });
        break;
      case 'rewind':
      case 'echoSpawn': {
        const notes = [880, 783.99, 659.25, 587.33, 880, 1046.5];
        notes.forEach((n, i) => playCelesta(n, i * 0.045, 0.09, 0.62, 'sfx'));
        break;
      }
      case 'restart':
        playCelesta(493.88, 0, 0.08, 0.4, 'sfx');
        playCelesta(392.0, 0.07, 0.08, 0.5, 'sfx');
        break;
      case 'levelComplete': {
        if (now - lastCelebrationAudioAt < 650) break;
        lastCelebrationAudioAt = now;
        duckMusic(2400);
        if (isChoirLevel) {
          // Echo Choir C -> G -> E resolution swelling into a happy Christmas chord
          const phrase = [523.25, 783.99, 659.25, 783.99, 1046.5];
          phrase.forEach((n, i) => playCelesta(n, i * 0.14, 0.115, 1.35, 'sfx'));
          playCelesta(523.25, 0.74, 0.09, 1.9, 'sfx');
          playCelesta(659.25, 0.74, 0.085, 1.9, 'sfx');
          playCelesta(783.99, 0.74, 0.085, 1.9, 'sfx');
        } else {
          const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
          notes.forEach((n, i) => playCelesta(n, i * 0.11, 0.115, 1.25, 'sfx'));
        }
        break;
      }
      case 'choirComplete': {
        if (now - lastCelebrationAudioAt < 650) break;
        lastCelebrationAudioAt = now;
        duckMusic(2600);
        const phrase = [523.25, 783.99, 659.25, 783.99, 1046.5];
        phrase.forEach((n, i) => playCelesta(n, i * 0.14, 0.115, 1.35, 'sfx'));
        playCelesta(523.25, 0.74, 0.09, 1.9, 'sfx');
        playCelesta(659.25, 0.74, 0.085, 1.9, 'sfx');
        playCelesta(783.99, 0.74, 0.085, 1.9, 'sfx');
        break;
      }
      case 'victory': {
        if (now - lastCelebrationAudioAt < 650) break;
        lastCelebrationAudioAt = now;
        // Original joyful Christmas finale ("Lights of Mistlewick")
        playPadChord([261.63, 329.63, 392.00, 523.25], 4.2, 0.045);
        const fanfare = [
          [523.25, 0.00], [659.25, 0.22], [783.99, 0.44], [1046.50, 0.68],
          [987.77, 1.12], [880.00, 1.38], [783.99, 1.64], [880.00, 2.02],
          [783.99, 2.34], [659.25, 2.66], [783.99, 3.00], [1046.50, 3.44],
        ];
        fanfare.forEach(([n, delay], i) => {
          playCelesta(n, delay, i === fanfare.length - 1 ? 0.14 : 0.11, i === fanfare.length - 1 ? 2.4 : 1.15, 'music');
        });
        playPadChord([174.61, 220.00, 261.63, 349.23], 3.2, 0.036);
        break;
      }
      default:
        break;
    }
  }

  /**
   * Sync soundtrack mood and layers directly from a presentation state snapshot.
   * Safe to call on every UI update.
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

    // Build current actor coordinates so we can detect steps onto C / G / E bells
    // even if the host controller does not forward individual 'bellRung' events.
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
      // Detect bells rung on a new turn (deduplicated per note per turn).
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
    savePref(MUTE_KEY, muted);
    applyGainTargets(0.05);
  }

  function setMusicMuted(value) {
    musicMuted = Boolean(value);
    savePref(MUSIC_MUTE_KEY, musicMuted);
    applyGainTargets(0.08);
  }

  function setSfxMuted(value) {
    sfxMuted = Boolean(value);
    savePref(SFX_MUTE_KEY, sfxMuted);
    applyGainTargets(0.04);
  }

  function setSpeechDucking(active) {
    speechDucking = Boolean(active);
    applyGainTargets(speechDucking ? 0.08 : 0.25);
  }

  function unlock() {
    ensureContext();
    applyGainTargets(0.08);
    if (!musicTimer && musicRunning) startAmbient();
  }

  // Unlock smoothly on first pointer/key gesture (required by desktop & mobile browsers).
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
    toggleMute() {
      setMuted(!muted);
      return muted;
    },
    setMusicMuted,
    isMusicMuted: () => musicMuted,
    toggleMusic() {
      setMusicMuted(!musicMuted);
      return musicMuted;
    },
    setSfxMuted,
    isSfxMuted: () => sfxMuted,
    setSpeechDucking,
    toggleSfx() {
      setSfxMuted(!sfxMuted);
      return sfxMuted;
    },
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
      }
    },
  };

  activeAudioInstance = controller;
  return controller;
}
