import test from 'node:test';
import assert from 'node:assert/strict';

import { ACTIONS } from '../src/game/actions.js';
import { LEVELS } from '../src/game/levels.js';
import { GameController } from '../src/game/gameController.js';
import { createAudio } from '../src/presentation/audio.js';
import { createSantaStoryteller } from '../src/presentation/santa.js';
import { controllerToPresentationState } from '../src/presentation/renderer.js';

const { RIGHT, WAIT } = ACTIONS;
const repeat = (action, count) => Array(count).fill(action);

function installMockAudioEnv({ readOnlyVolume = false } = {}) {
  const listeners = new Map();
  const docListeners = new Map();
  const addL = (map, evt, fn) => {
    if (!map.has(evt)) map.set(evt, new Set());
    map.get(evt).add(fn);
  };
  const removeL = (map, evt, fn) => map.get(evt)?.delete(fn);

  const storage = new Map();
  const mockStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  };

  let oscCount = 0;
  const audioInstances = [];
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevAudio = globalThis.Audio;

  globalThis.document = {
    hidden: false,
    addEventListener: (e, fn) => addL(docListeners, e, fn),
    removeEventListener: (e, fn) => removeL(docListeners, e, fn),
  };

  globalThis.window = {
    sessionStorage: mockStorage,
    localStorage: mockStorage,
    addEventListener: (e, fn) => addL(listeners, e, fn),
    removeEventListener: (e, fn) => removeL(listeners, e, fn),
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    AudioContext: class {
      constructor() {
        this.currentTime = 0;
        this.sampleRate = 44100;
        this.state = 'running';
        this.destination = {};
      }
      resume() { return Promise.resolve(); }
      close() { return Promise.resolve(); }
      createGain() {
        return {
          gain: {
            value: 1,
            setTargetAtTime() {},
            setValueAtTime() {},
            linearRampToValueAtTime() {},
            exponentialRampToValueAtTime() {},
          },
          connect() {},
        };
      }
      createBuffer(_ch, len) { return { getChannelData: () => new Float32Array(len) }; }
      createConvolver() { return { buffer: null, connect() {} }; }
      createOscillator() {
        oscCount += 1;
        return {
          type: 'sine',
          frequency: { setValueAtTime() {} },
          detune: { setValueAtTime() {} },
          connect() {},
          start() {},
          stop() {},
        };
      }
      createBufferSource() { return { buffer: null, connect() {}, start() {}, stop() {} }; }
      createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect() {} }; }
    },
  };

  globalThis.Audio = class MockAudio {
    constructor(src) {
      this.src = src;
      this.loop = false;
      this.preload = 'auto';
      this.muted = false;
      this.paused = true;
      this.currentTime = 0;
      this.playCalls = 0;
      this.pauseCalls = 0;
      this._vol = 1;
      if (readOnlyVolume) {
        Object.defineProperty(this, 'volume', {
          get: () => 1,
          set: () => {},
          configurable: true,
        });
      }
      audioInstances.push(this);
    }
    get volume() { return this._vol; }
    set volume(v) { this._vol = v; }
    play() {
      this.playCalls += 1;
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
      this.pauseCalls += 1;
    }
  };

  return {
    storage,
    audioInstances,
    getOscCount: () => oscCount,
    resetOscCount: () => { oscCount = 0; },
    restore() {
      globalThis.window = prevWindow;
      globalThis.document = prevDocument;
      globalThis.Audio = prevAudio;
    },
  };
}

test('Music Off pauses background music cleanly and Music On resumes without restarting', async () => {
  const env = installMockAudioEnv();
  try {
    const audio = createAudio({ fadeMs: 60 });
    audio.unlock();
    audio.startAmbient();

    const bgmList = env.audioInstances.filter((a) => a.src.includes('uploaded_media_1798174476440'));
    assert.equal(bgmList.length, 1);
    const bgm = bgmList[0];
    assert.equal(audio.isMusicPlaying(), true);

    // Advance playback position so we can verify Music On does not restart from 0.
    bgm.currentTime = 42.5;

    // Toggle Music Off
    audio.setMusicMuted(true);
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(audio.isMusicMuted(), true);
    assert.equal(audio.isMusicPlaying(), false);
    assert.equal(bgm.paused, true);
    assert.equal(bgm.muted, true);
    assert.equal(env.storage.get('echoes-of-christmas-music-muted'), '1');

    // Toggle Music On -> resumes at currentTime 42.5 without restarting from 0
    audio.setMusicMuted(false);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(audio.isMusicMuted(), false);
    assert.equal(audio.isMusicPlaying(), true);
    assert.equal(bgm.paused, false);
    assert.equal(bgm.muted, false);
    assert.equal(bgm.currentTime, 42.5);
    assert.equal(env.storage.get('echoes-of-christmas-music-muted'), '0');

    audio.destroy();
  } finally {
    env.restore();
  }
});

test('Music Off pauses immediately on read-only volume browsers (e.g. iOS Safari)', () => {
  const env = installMockAudioEnv({ readOnlyVolume: true });
  try {
    const audio = createAudio({ fadeMs: 180 });
    audio.unlock();
    audio.startAmbient();
    const bgm = env.audioInstances[0];
    assert.equal(bgm.paused, false);

    audio.setMusicMuted(true);
    assert.equal(bgm.paused, true);
    assert.equal(bgm.muted, true);
    audio.destroy();
  } finally {
    env.restore();
  }
});

test('Creating a second audio instance destroys the previous one so no double music plays', () => {
  const env = installMockAudioEnv();
  try {
    const first = createAudio({ fadeMs: 0 });
    first.unlock();
    first.startAmbient();
    const firstBgm = env.audioInstances[0];
    assert.equal(firstBgm.paused, false);

    const second = createAudio({ fadeMs: 0 });
    assert.equal(firstBgm.paused, true);
    assert.equal(firstBgm.src, '');

    second.unlock();
    second.startAmbient();
    const secondBgm = env.audioInstances[1];
    assert.equal(secondBgm.paused, false);

    second.setMusicMuted(true);
    assert.equal(secondBgm.paused, true);
    second.destroy();
  } finally {
    env.restore();
  }
});

test('SFX and Santa Voice remain independent when Music is Off, and audio never duplicates across level changes', () => {
  const env = installMockAudioEnv();
  try {
    const audio = createAudio({ fadeMs: 0 });
    const santa = createSantaStoryteller({ voiceMuted: false, allowBrowserSpeech: false });
    audio.unlock();
    audio.startAmbient();

    audio.setMusicMuted(true);
    assert.equal(audio.isMusicPlaying(), false);

    // SFX still play when Music is Off
    env.resetOscCount();
    audio.play('bell', { note: 'C', actor: 0 });
    assert.ok(env.getOscCount() >= 4, 'Bell SFX should still play when Music is Off');

    // Santa Voice mute state is independent of Music Off
    assert.equal(santa.isVoiceMuted(), false);
    santa.setVoiceMuted(true);
    assert.equal(audio.isSfxMuted(), false);
    assert.equal(audio.isMusicMuted(), true);
    santa.setVoiceMuted(false);

    // Changing Sound Effects Off does not turn Music On or change Santa Voice
    audio.setSfxMuted(true);
    assert.equal(audio.isMusicMuted(), true);
    assert.equal(santa.isVoiceMuted(), false);
    audio.setSfxMuted(false);

    // Turning Music On across all screens keeps exactly ONE BGM instance
    audio.setMusicMuted(false);
    for (const screen of ['title', 'levelSelect', 'playing', 'paused', 'levelComplete', 'victory']) {
      audio.syncState({ screen, levelIndex: screen === 'playing' ? 3 : 0, levelId: screen === 'playing' ? 'echo-choir' : 'first-echo' });
    }
    const bgmInstances = env.audioInstances.filter((a) => a.src.includes('uploaded_media_1798174476440'));
    assert.equal(bgmInstances.length, 1);

    santa.destroy();
    audio.destroy();
  } finally {
    env.restore();
  }
});

test('Echo Choir starts clean with zero melody progress, rewind creates expected echo, and 14-turn solve succeeds', () => {
  const choirIdx = LEVELS.findIndex((lvl) => lvl.id === 'echo-choir');
  const controller = new GameController(LEVELS);
  controller.selectLevel(choirIdx); // Echo Choir

  let snap = controllerToPresentationState(controller);
  assert.equal(snap.levelId, 'echo-choir');
  assert.equal(snap.turn, 0);
  assert.equal(snap.melodyProgress, 0);
  assert.equal(snap.echoes.length, 0);
  assert.deepEqual(snap.melody, ['C', 'G', 'E']);
  assert.equal(snap.gates[0].open, false);

  // Step right 6 times to reach the C bell, then rewind (tutorial step progression)
  for (const action of repeat(RIGHT, 6)) {
    assert.equal(controller.handleAction(action).accepted, true);
  }
  assert.equal(controller.resetTimeline().accepted, true);

  snap = controllerToPresentationState(controller);
  assert.equal(snap.turn, 0);
  assert.equal(snap.echoes.length, 1);
  assert.equal(snap.melodyProgress, 0, 'No false wrong-note or melody progress after rewind');
  assert.equal(snap.gates[0].open, false);

  // Intended 14-turn final attempt: wait 5 turns for echo to ring C, then walk through G, E, gate, tree
  for (const action of [...repeat(WAIT, 5), ...repeat(RIGHT, 9)]) {
    assert.equal(controller.handleAction(action).accepted, true);
  }
  snap = controllerToPresentationState(controller);
  assert.equal(snap.screen, 'levelComplete');
  assert.equal(snap.turn, 14);
  assert.equal(snap.melodyProgress, 3);
  assert.equal(snap.gates[0].open, true);
});
