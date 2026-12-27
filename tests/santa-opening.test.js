import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CAMPAIGN_MANIFEST } from '../src/game/campaignManifest.js';
import {
  SANTA_SCRIPTS,
  SANTA_VOICE_FILES,
  SANTA_VOICE_TEXTS,
  createSantaStoryteller,
  getFallbackDialogue,
} from '../src/presentation/santa.js';
import { SANTA_LEVEL_INTROS } from '../src/presentation/santaLevelIntros.js';
import { getSantaOpeningCue } from '../src/presentation/ui.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUDIO_DIR = path.resolve(__dirname, '..', 'public', 'audio', 'santa');
const LEVEL_IDS = CAMPAIGN_MANIFEST.map((lvl) => lvl.id);

function installFakeAudioEnv() {
  const previous = {
    Audio: globalThis.Audio,
    window: globalThis.window,
  };
  class FakeAudio {
    constructor(src) {
      this.src = src;
      this.playCalls = 0;
      this.paused = true;
      this.volume = 1;
      FakeAudio.instances.push(this);
    }
    play() {
      this.playCalls += 1;
      this.paused = false;
      if (typeof this.onplay === 'function') this.onplay();
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
    removeAttribute(name) {
      if (name === 'src') this.src = '';
    }
    load() {}
  }
  FakeAudio.instances = [];
  const listeners = new Map();
  globalThis.Audio = FakeAudio;
  globalThis.window = {
    localStorage: {
      getItem: () => null,
      setItem: () => {},
    },
    addEventListener(type, fn) {
      listeners.set(type, [...(listeners.get(type) || []), fn]);
    },
    removeEventListener(type, fn) {
      listeners.set(type, (listeners.get(type) || []).filter((item) => item !== fn));
    },
    speechSynthesis: undefined,
    SpeechSynthesisUtterance: undefined,
  };
  return {
    FakeAudio,
    restore() {
      if (previous.Audio === undefined) delete globalThis.Audio;
      else globalThis.Audio = previous.Audio;
      if (previous.window === undefined) delete globalThis.window;
      else globalThis.window = previous.window;
    },
  };
}

test('dashboard title uses the full Mistlewick story and title:intro, not the laugh clip', async () => {
  assert.match(SANTA_SCRIPTS.title.intro, /Mistlewick/);
  assert.match(SANTA_SCRIPTS.title.intro, /Great Everlight/);
  assert.notEqual(SANTA_SCRIPTS.title.intro.trim(), 'Ho ho ho!');
  assert.equal(SANTA_VOICE_FILES['title:intro'], 'title-intro.mp3');
  assert.notEqual(SANTA_VOICE_FILES['title:intro'], SANTA_VOICE_FILES['greeting:ho-ho-ho']);
  assert.equal(SANTA_VOICE_TEXTS['title:intro'], SANTA_SCRIPTS.title.intro);
  assert.equal(getFallbackDialogue({ type: 'title' }), SANTA_SCRIPTS.title.intro);

  let fetchCalls = 0;
  const santa = createSantaStoryteller({
    aiEndpoint: 'http://api.test/api/santa/dialogue/',
    fetch: async () => {
      fetchCalls += 1;
      throw new Error('scriptOnly dialogue must not call the live AI endpoint');
    },
    voiceMuted: true,
    allowBrowserSpeech: false,
  });
  const result = await santa.requestDialogue({ type: 'title' }, null, { scriptOnly: true });
  assert.equal(fetchCalls, 0);
  assert.equal(result.text, SANTA_SCRIPTS.title.intro);
  assert.equal(result.clipKey, 'title:intro');
  assert.equal(result.type, 'title');
  assert.equal(result.provider, 'script-fallback');
  assert.equal(result.isLiveAi, false);
});

test('dashboard opening cue requests title once per entry and level intros once per level change', () => {
  // First dashboard load.
  assert.equal(getSantaOpeningCue({ screen: 'title', prevScreen: 'boot', spokenTitle: false }), 'title');
  // Any title rerender must not replay the welcome.
  assert.equal(getSantaOpeningCue({ screen: 'title', prevScreen: 'title', spokenTitle: true }), null);
  // Continue from dashboard: the next cue is the saved level intro, never title again.
  assert.equal(
    getSantaOpeningCue({ screen: 'playing', prevScreen: 'title', levelIndex: 4, spokenTitle: true, lastIntroLevel: -1 }),
    'intro',
  );
  // Gameplay rerenders, turns, and pause/resume must not repeat the intro.
  assert.equal(
    getSantaOpeningCue({ screen: 'playing', prevScreen: 'playing', levelIndex: 4, spokenTitle: true, lastIntroLevel: 4 }),
    null,
  );
  assert.equal(
    getSantaOpeningCue({ screen: 'playing', prevScreen: 'paused', levelIndex: 4, spokenTitle: true, lastIntroLevel: 4 }),
    null,
  );
  // Moving to another level triggers that level's intro once.
  assert.equal(
    getSantaOpeningCue({ screen: 'playing', prevScreen: 'playing', levelIndex: 5, spokenTitle: true, lastIntroLevel: 4 }),
    'intro',
  );
  // Returning to the dashboard starts a new title entry after its state reset.
  assert.equal(getSantaOpeningCue({ screen: 'title', prevScreen: 'playing', spokenTitle: false }), 'title');
});

test('all 25 levels have unique, appropriate intros with matching registered audio files', () => {
  assert.equal(LEVEL_IDS.length, 25);
  const texts = new Set();
  const files = new Set();
  const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const counts = {
    once: 1, twice: 2, 'three times': 3, 'four times': 4, 'five times': 5,
    'six times': 6, 'seven times': 7, 'eight times': 8, 'nine times': 9, 'ten times': 10,
  };

  for (const level of CAMPAIGN_MANIFEST) {
    const intro = SANTA_LEVEL_INTROS[level.id];
    assert.ok(intro, `missing intro for ${level.id}`);
    assert.ok(intro.text.length >= 220, `${level.id} intro is too short to explain story, mechanic, goal and first action`);
    assert.ok(!texts.has(intro.text), `${level.id} intro duplicates another level`);
    texts.add(intro.text);

    // Story connection to Mistlewick and the Great Everlight campaign.
    assert.match(intro.text, /Mistlewick|village|grove|Choir|Everlight|Christmas|Santa|square|courtyard|ridge|cottage/i, level.id);
    // Actual puzzle mechanic and objective.
    assert.match(intro.text, /echo|plate|bell|lantern/i, level.id);
    assert.match(intro.text, /tree|Great Everlight|save Christmas/i, level.id);
    // A concrete first action ending in a rewind.
    assert.match(intro.text, /Start by .+?press(?:ing)? R\b/, level.id);

    // The first-action walk must stay on the level map and end on plate A or bell C.
    const startSegment = intro.text.match(/Start by (.+?)(?:,? then press R|,? and press(?:ing)? R)/)?.[1];
    assert.ok(startSegment, `${level.id} first action is missing`);
    const steps = [...startSegment.matchAll(/(up|down|left|right)(?: (once|twice|three times|four times|five times|six times|seven times|eight times|nine times|ten times|\d+ times))?/g)];
    let x = 0;
    let y = 0;
    for (let r = 0; r < level.map.length; r += 1) {
      const c = level.map[r].indexOf('S');
      if (c >= 0) { x = c; y = r; }
    }
    let blocked = false;
    for (const step of steps) {
      const [dx, dy] = dirs[step[1]];
      const count = step[2] ? (counts[step[2]] || parseInt(step[2], 10)) : 1;
      for (let i = 0; i < count; i += 1) {
        x += dx;
        y += dy;
        const tile = level.map[y]?.[x];
        if (!tile || tile === '#') { blocked = true; break; }
      }
      if (blocked) break;
    }
    assert.equal(blocked, false, `${level.id} first action walks into a wall`);
    const endTile = level.map[y][x];
    assert.match(endTile, /[A-Ca-c]/, `${level.id} first action should end on a plate or bell, got ${endTile}`);

    // Stable filename derived from level id, registered and present on disk.
    assert.equal(intro.audioFile, `${level.id}-intro.mp3`);
    assert.equal(SANTA_VOICE_FILES[`intro:${level.id}`], intro.audioFile);
    assert.equal(SANTA_VOICE_TEXTS[`intro:${level.id}`], intro.text);
    assert.ok(!files.has(intro.audioFile), `${intro.audioFile} used twice`);
    files.add(intro.audioFile);
    const fullPath = path.join(AUDIO_DIR, intro.audioFile);
    assert.ok(fs.existsSync(fullPath), `missing recording ${intro.audioFile}`);
    assert.ok(fs.statSync(fullPath).size > 5000, `${intro.audioFile} is unexpectedly small`);
    assert.equal(getFallbackDialogue({ levelId: level.id, type: 'intro' }), intro.text);
  }

  const titlePath = path.join(AUDIO_DIR, SANTA_VOICE_FILES['title:intro']);
  assert.ok(fs.existsSync(titlePath), 'missing title-intro.mp3');
  assert.ok(fs.statSync(titlePath).size > 5000, 'title-intro.mp3 is unexpectedly small');
  assert.equal(Object.keys(SANTA_LEVEL_INTROS).length, 25);
  assert.deepEqual(Object.keys(SANTA_LEVEL_INTROS), LEVEL_IDS);
  assert.equal(
    Object.keys(SANTA_VOICE_FILES).filter((key) => key.startsWith('intro:')).length,
    25,
  );
});

test('all 25 level intros stay script-only and return their exact matching text', async () => {
  let fetchCalls = 0;
  const santa = createSantaStoryteller({
    aiEndpoint: 'http://api.test/api/santa/dialogue/',
    fetch: async () => {
      fetchCalls += 1;
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ text: 'Live AI line that would not match the recording.', provider: 'groq' }),
      };
    },
    voiceMuted: true,
    allowBrowserSpeech: false,
  });
  for (const level of CAMPAIGN_MANIFEST) {
    const result = await santa.requestDialogue(
      { levelId: level.id, levelIndex: level.number - 1, type: 'intro' },
      null,
      { scriptOnly: true },
    );
    assert.equal(result.text, SANTA_LEVEL_INTROS[level.id].text);
    assert.equal(result.clipKey, `intro:${level.id}`);
    assert.equal(result.isLiveAi, false);
  }
  assert.equal(fetchCalls, 0);

  // A live AI reply may keep its label for hints/Ask Santa, but cannot hijack
  // a later script-only intro that has a prerecorded clip.
  const hybrid = createSantaStoryteller({
    aiEndpoint: 'http://api.test/api/santa/dialogue/',
    fetch: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ text: 'A live Groq sentence about Reverse Hymn.', provider: 'groq' }),
    }),
    voiceMuted: true,
    allowBrowserSpeech: false,
  });
  const live = await hybrid.requestDialogue({ levelId: 'reverse-hymn', levelIndex: 16, type: 'intro' });
  assert.equal(live.provider, 'groq');
  assert.equal(live.isLiveAi, true);
  const scripted = await hybrid.requestDialogue(
    { levelId: 'reverse-hymn', levelIndex: 16, type: 'intro' },
    null,
    { scriptOnly: true },
  );
  assert.equal(scripted.text, SANTA_LEVEL_INTROS['reverse-hymn'].text);
  assert.equal(scripted.isLiveAi, false);
});

test('recorded voice plays only for matching text; mismatches and missing clips fall back to honest subtitles', () => {
  const env = installFakeAudioEnv();
  try {
    const statuses = [];
    const santa = createSantaStoryteller({
      aiEndpoint: '',
      voiceMuted: false,
      allowBrowserSpeech: false,
      onVoiceStatus: (status) => statuses.push(status),
    });

    // Matching dashboard title line plays title-intro.mp3.
    assert.equal(
      santa.speak(SANTA_SCRIPTS.title.intro, 'title:intro', { force: true, localOnly: true }),
      true,
    );
    assert.equal(env.FakeAudio.instances.at(-1).src, './audio/santa/title-intro.mp3');
    assert.equal(santa.getVoiceStatus(), 'recorded');
    assert.equal(env.FakeAudio.instances.at(-1).src.includes('ho-ho-ho'), false);

    // Duplicate call for the same active line does not create overlapping audio.
    const countBefore = env.FakeAudio.instances.length;
    assert.equal(santa.speak(SANTA_SCRIPTS.title.intro, 'title:intro'), true);
    assert.equal(env.FakeAudio.instances.length, countBefore);

    // Mismatched text must never use the existing title recording.
    const mismatchCount = env.FakeAudio.instances.length;
    assert.equal(
      santa.speak('A different live AI welcome that does not match.', 'title:intro', { force: true, localOnly: true }),
      false,
    );
    assert.equal(env.FakeAudio.instances.length, mismatchCount);
    assert.equal(santa.getVoiceStatus(), 'text-only');
    assert.match(santa.getVoiceError(), /no matching prerecorded/i);
    assert.equal(santa.getCurrentLine(), 'A different live AI welcome that does not match.');

    // Matching level intro uses its own file.
    const frosty = SANTA_LEVEL_INTROS['frosty-detour'].text;
    assert.equal(santa.speak(frosty, 'intro:frosty-detour', { force: true, localOnly: true }), true);
    assert.equal(env.FakeAudio.instances.at(-1).src, './audio/santa/frosty-detour-intro.mp3');

    // Unregistered clip key reports honestly instead of playing anything.
    const missingCount = env.FakeAudio.instances.length;
    assert.equal(
      santa.speak('A line with no registered recording.', 'intro:not-registered', { force: true, localOnly: true }),
      false,
    );
    assert.equal(env.FakeAudio.instances.length, missingCount);
    assert.equal(santa.getVoiceStatus(), 'text-only');
    assert.match(santa.getVoiceError(), /no matching Santa voice clip/i);

    // Speech error marks the clip missing and falls back honestly.
    assert.equal(santa.speak(SANTA_SCRIPTS.title.intro, 'title:intro', { force: true, localOnly: true }), true);
    const broken = env.FakeAudio.instances.at(-1);
    broken.onerror();
    assert.equal(santa.getVoiceStatus(), 'text-only');
    assert.match(santa.getVoiceError(), /Subtitles are shown/i);
    const brokenCount = env.FakeAudio.instances.length;
    assert.equal(santa.speak(SANTA_SCRIPTS.title.intro, 'title:intro', { force: true, localOnly: true }), false);
    assert.equal(env.FakeAudio.instances.length, brokenCount);

    assert.ok(statuses.some((status) => status.status === 'text-only'));
    santa.stopSpeaking();
  } finally {
    env.restore();
  }
});

test('Skip, Replay, mute, and voice toggles still work for dashboard and level lines', () => {
  const env = installFakeAudioEnv();
  try {
    const santa = createSantaStoryteller({
      aiEndpoint: '',
      voiceMuted: false,
      allowBrowserSpeech: false,
    });

    // Play, then skip: callbacks stop, status is honest, and the same line does not replay.
    let ended = 0;
    assert.equal(
      santa.speak(SANTA_SCRIPTS.title.intro, 'title:intro', {
        force: true,
        localOnly: true,
        onEnded: () => { ended += 1; },
      }),
      true,
    );
    const first = env.FakeAudio.instances.at(-1);
    first.onended();
    assert.equal(ended, 1);
    assert.equal(santa.isSpeaking(), false);

    assert.equal(santa.speak(SANTA_SCRIPTS.title.intro, 'title:intro', { localOnly: true }), true);
    const second = env.FakeAudio.instances.at(-1);
    const beforeSkip = env.FakeAudio.instances.length;
    santa.skip();
    assert.equal(santa.isSpeaking(), false);
    assert.equal(santa.getVoiceStatus(), 'text-only');
    assert.match(santa.getVoiceError(), /Voice skipped/);
    // Skipped key stays silent until an explicit Replay/force.
    assert.equal(santa.speak(SANTA_SCRIPTS.title.intro, 'title:intro', { localOnly: true }), false);
    assert.equal(env.FakeAudio.instances.length, beforeSkip);
    second.onended?.();
    assert.equal(ended, 1);

    // Replay starts the current line again with a fresh audio element.
    assert.equal(santa.replay(), true);
    assert.ok(env.FakeAudio.instances.length > beforeSkip);
    assert.equal(env.FakeAudio.instances.at(-1).src, './audio/santa/title-intro.mp3');
    assert.equal(santa.isSpeaking(), true);

    // Mute stops active voice and blocks replay until unmuted.
    santa.setVoiceMuted(true);
    assert.equal(santa.isSpeaking(), false);
    const whileMuted = env.FakeAudio.instances.length;
    assert.equal(santa.replay(), false);
    assert.equal(env.FakeAudio.instances.length, whileMuted);
    santa.setVoiceMuted(false);
    assert.equal(santa.replay(), true);
    assert.ok(env.FakeAudio.instances.length > whileMuted);

    // Switching to a different level line stops the previous clip first (no overlap).
    const previous = env.FakeAudio.instances.at(-1);
    assert.equal(
      santa.speak(SANTA_LEVEL_INTROS['patient-step'].text, 'intro:patient-step', { force: true, localOnly: true }),
      true,
    );
    assert.equal(previous.paused, true);
    assert.equal(env.FakeAudio.instances.at(-1).src, './audio/santa/patient-step-intro.mp3');

    // A new request cancels/replaces the current line and ignores stale callbacks.
    const stale = env.FakeAudio.instances.at(-1);
    assert.equal(
      santa.speak(SANTA_LEVEL_INTROS['cottage-loop'].text, 'intro:cottage-loop', { force: true, localOnly: true }),
      true,
    );
    const active = env.FakeAudio.instances.at(-1);
    let staleEnded = 0;
    stale.onended = () => { staleEnded += 1; };
    stale.onended();
    assert.equal(santa.isSpeaking(), true);
    active.onended();
    assert.equal(santa.isSpeaking(), false);
    santa.stopSpeaking();
  } finally {
    env.restore();
  }
});
