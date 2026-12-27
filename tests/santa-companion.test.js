import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LEVEL_BRIEFS,
  buildSavedAskReply,
  buildTutorialSteps,
  getLevelBrief,
} from '../src/presentation/ui.js';
import {
  SANTA_SCRIPTS,
  SANTA_VOICE_FILES,
  SANTA_VOICE_TEXTS,
  buildDialoguePayload,
  createSantaStoryteller,
  describeProvider,
  doesClipMatchText,
  getExpectedClipText,
  getFallbackDialogue,
  normalizeDialogueForClipMatch,
  resolveAiEndpoint,
  resolveLevelKey,
  resolveVoiceEndpoint,
} from '../src/presentation/santa.js';
import {
  createBackendClient,
  resolveApiBaseUrl,
} from '../src/presentation/api.js';
import { CAMPAIGN_MANIFEST, LEVEL_BY_ID } from '../src/game/campaignManifest.js';
import { SANTA_LEVEL_INTROS } from '../src/presentation/santaLevelIntros.js';

function jsonResponse(data, { ok = true, status = 200, headers = {} } = {}) {
  return {
    ok,
    status,
    headers: { get: (key) => headers[key] ?? headers[key.toLowerCase()] ?? null },
    json: async () => data,
    blob: async () => ({ size: 0 }),
  };
}

test('describeProvider labels live AI and saved replies honestly', () => {
  const groq = describeProvider('groq');
  assert.equal(groq.isLiveAi, true);
  assert.equal(groq.source, 'ai');
  assert.equal(groq.label, 'Live AI \u00b7 Groq');

  const openai = describeProvider('openai');
  assert.equal(openai.isLiveAi, true);
  assert.equal(openai.source, 'ai');
  assert.equal(openai.label, 'Live AI \u00b7 OpenAI');

  const safety = describeProvider('safety-guard');
  assert.equal(safety.isLiveAi, false);
  assert.equal(safety.source, 'script');
  assert.equal(safety.label, 'Saved safety reply');

  for (const provider of ['script-fallback', 'cache', '', null, undefined]) {
    const saved = describeProvider(provider);
    assert.equal(saved.isLiveAi, false);
    assert.equal(saved.source, 'script');
    assert.equal(saved.label, 'Saved hint \u00b7 not live AI');
  }
});

test('resolveLevelKey accepts all 25 campaign rooms and falls back by index', () => {
  assert.equal(resolveLevelKey('frosty-detour', 1), 'frosty-detour');
  assert.equal(resolveLevelKey('reverse-hymn', 16), 'reverse-hymn');
  assert.equal(resolveLevelKey('great-everlight', 24), 'great-everlight');
  assert.equal(resolveLevelKey('', 24), 'great-everlight');
  assert.equal(resolveLevelKey('', 0), 'first-echo');
  assert.equal(resolveLevelKey('not-a-level', 2), 'patient-step');
  assert.equal(resolveLevelKey('', 99), 'first-echo');
});

test('buildDialoguePayload carries live state, guidance mode, and trimmed recent history', () => {
  const moves = Array.from({ length: 25 }, (_, index) => `move-${index}`);
  const mistakes = Array.from({ length: 12 }, (_, index) => `mistake-${index}`);
  const payload = buildDialoguePayload({
    levelId: 'reverse-hymn',
    levelIndex: 16,
    type: 'encouragement',
    progressTag: 'progressMelody1',
    guidanceMode: 'extra',
    turn: 12,
    echoCount: 2,
    melodyProgress: 1,
    progress: {
      turn: 12,
      echo_count: 2,
      melody_progress: 1,
      attempts: 3,
      rewinds: 2,
      mistakes: 1,
      time_spent_seconds: 48,
      gates_open: { 1: false },
      plates_active: { A: true },
      switches_latched: { K: false },
      player_position: { x: 4, y: 1 },
      recent_moves: moves,
      recent_mistakes: mistakes,
    },
  });

  assert.equal(payload.level_id, 'reverse-hymn');
  assert.equal(payload.type, 'encouragement');
  assert.equal(payload.progress_tag, 'progressMelody1');
  assert.equal(payload.guidance_mode, 'extra');
  assert.equal(payload.progress.turn, 12);
  assert.equal(payload.progress.echo_count, 2);
  assert.equal(payload.progress.melody_progress, 1);
  assert.equal(payload.progress.attempts, 3);
  assert.equal(payload.progress.rewinds, 2);
  assert.equal(payload.progress.mistakes, 1);
  assert.equal(payload.progress.time_spent_seconds, 48);
  assert.deepEqual(payload.progress.gates_open, { 1: false });
  assert.deepEqual(payload.progress.plates_active, { A: true });
  assert.deepEqual(payload.progress.switches_latched, { K: false });
  assert.deepEqual(payload.progress.player_position, { x: 4, y: 1 });
  assert.equal(payload.progress.recent_moves.length, 20);
  assert.equal(payload.progress.recent_moves[0], 'move-5');
  assert.equal(payload.progress.recent_moves[19], 'move-24');
  assert.equal(payload.progress.recent_mistakes.length, 10);
  assert.equal(payload.progress.recent_mistakes[0], 'mistake-2');
  assert.equal(payload.progress.recent_mistakes[9], 'mistake-11');

  const defaults = buildDialoguePayload({
    levelIndex: 24,
    turn: 3,
    echoCount: 1,
    melodyProgress: 0,
  });
  assert.equal(defaults.level_id, 'great-everlight');
  assert.equal(defaults.type, 'intro');
  assert.equal(defaults.progress_tag, '');
  assert.equal(defaults.guidance_mode, 'normal');
  assert.equal(defaults.progress.turn, 3);
  assert.equal(defaults.progress.echo_count, 1);
  assert.equal(defaults.progress.attempts, 1);
  assert.deepEqual(defaults.progress.recent_moves, []);
  assert.deepEqual(defaults.progress.gates_open, {});
  assert.equal(defaults.progress.player_position, null);
});

test('getFallbackDialogue uses real manifest facts for generated campaign levels', () => {
  const frosty = LEVEL_BY_ID['frosty-detour'];
  assert.equal(getFallbackDialogue({ levelId: 'frosty-detour', type: 'intro' }), SANTA_LEVEL_INTROS['frosty-detour'].text);
  assert.equal(getFallbackDialogue({ levelId: 'frosty-detour', type: 'hint' }), frosty.hint);
  assert.match(getFallbackDialogue({ levelId: 'frosty-detour', type: 'victory' }), /Frosty Detour/);
  assert.match(
    getFallbackDialogue({ levelId: 'frosty-detour', type: 'encouragement', progressTag: 'progressBlocked' }),
    new RegExp(frosty.challenge.slice(0, 18)),
  );

  // Reverse Hymn sings G -> E -> C, so feedback must never hardcode C-G-E.
  assert.match(
    getFallbackDialogue({ levelId: 'reverse-hymn', type: 'encouragement', progressTag: 'progressMelodyReset' }),
    /first note, G/,
  );
  assert.match(
    getFallbackDialogue({ levelId: 'reverse-hymn', type: 'encouragement', progressTag: 'progressMelodyResetC' }),
    /restarted on G/,
  );
  assert.match(
    getFallbackDialogue({ levelId: 'reverse-hymn', type: 'encouragement', progressTag: 'progressMelody1' }),
    /ring the E bell next/,
  );
  assert.match(
    getFallbackDialogue({ levelId: 'reverse-hymn', type: 'encouragement', progressTag: 'progressMelody2' }),
    /C bell left/,
  );
});

test('getLevelBrief explains why, goal, mechanic, and first action for every room', () => {
  assert.equal(Object.keys(LEVEL_BRIEFS).length, 4);

  const firstEcho = getLevelBrief('first-echo', { melody: [] });
  assert.match(firstEcho.why, /Great Everlight went dark/);
  assert.match(firstEcho.goal, /plate A/);
  assert.match(firstEcho.how, /Press R/);
  assert.match(firstEcho.first, /Right \(or D\) twice/);

  const choir = getLevelBrief('echo-choir', {
    levelName: 'The Echo Choir',
    melody: ['C', 'G', 'E'],
  });
  assert.match(choir.goal, /C \u2192 G \u2192 E/);
  assert.match(choir.how, /echo rings C first/);
  assert.match(choir.how, /repeats your walk/);
  assert.match(choir.first, /C bell/);

  const frostyMeta = {
    levelName: 'Frosty Detour',
    objective: 'Guide an echo onto the north plate and reach the tree.',
    hint: 'Follow the winding lane up to plate A and press R.',
    santaIntro: 'The snowdrifts piled up in this lane!',
    challenge: 'Route an echo around a snowy wall to plate A',
    melody: [],
  };
  const frosty = getLevelBrief('frosty-detour', frostyMeta);
  assert.equal(frosty.why, frostyMeta.santaIntro);
  assert.equal(frosty.goal, frostyMeta.objective);
  assert.match(frosty.how, /Route an echo around a snowy wall to plate A/);
  assert.match(frosty.how, /press R/);
  assert.match(frosty.how, /Space waits/);
  assert.equal(frosty.first, frostyMeta.hint);

  const reverseMeta = {
    levelName: 'Reverse Hymn',
    objective: 'Hold plate A and ring G, then E, then C to open gate 1.',
    hint: 'Hold plate A with echo 1. Send echo 2 to ring G.',
    santaIntro: 'A song sung backwards!',
    challenge: 'Sing G \u2192 E \u2192 C while holding plate A',
    melody: ['G', 'E', 'C'],
  };
  const reverse = getLevelBrief('reverse-hymn', reverseMeta);
  assert.equal(reverse.why, reverseMeta.santaIntro);
  assert.equal(reverse.goal, reverseMeta.objective);
  assert.match(reverse.how, /G \u2192 E \u2192 C/);
  assert.match(reverse.how, /press R/);
  assert.equal(reverse.first, reverseMeta.hint);
});

test('buildTutorialSteps includes a level-specific opening goal and echo/bell lesson', () => {
  const choirState = { levelName: 'The Echo Choir', melody: ['C', 'G', 'E'] };
  const choirBrief = getLevelBrief('echo-choir', choirState);
  const choirSteps = buildTutorialSteps('echo-choir', choirState, choirBrief);
  assert.equal(choirSteps.length, 5);
  assert.equal(choirSteps[0].element, '[data-role="objective"]');
  assert.match(choirSteps[0].popover.description, /The Echo Choir:/);
  assert.match(choirSteps[0].popover.description, new RegExp(choirBrief.why.slice(0, 28)));
  assert.match(choirSteps[0].popover.description, /Your goal: .*C \u2192 G \u2192 E/);
  assert.match(choirSteps[0].popover.description, /First step: .*C bell/);
  assert.equal(choirSteps[4].element, '[data-role="melody-bar"]');
  assert.equal(choirSteps[4].popover.title, '5. Ring the Bells: C \u2192 G \u2192 E');
  assert.match(choirSteps[4].popover.description, /echo to ring C/);
  assert.match(choirSteps[4].popover.description, /ring G, then E yourself/);

  const reverseState = { levelName: 'Reverse Hymn', melody: ['G', 'E', 'C'] };
  const reverseSteps = buildTutorialSteps('reverse-hymn', reverseState);
  assert.equal(reverseSteps[4].popover.title, '5. Ring the Bells: G \u2192 E \u2192 C');
  assert.match(reverseSteps[4].popover.description, /walk past the others to G/);
  assert.match(reverseSteps[4].popover.description, /ring G, then ring E, then C yourself/);

  const frostyMeta = {
    levelName: 'Frosty Detour',
    objective: 'Guide an echo onto the north plate and reach the tree.',
    hint: 'Follow the winding lane up to plate A and press R.',
    santaIntro: 'The snowdrifts piled up in this lane!',
    challenge: 'Route an echo around a snowy wall to plate A',
    melody: [],
  };
  const frostySteps = buildTutorialSteps('frosty-detour', frostyMeta);
  assert.equal(frostySteps.length, 5);
  assert.equal(frostySteps[4].element, '[data-tut="echoes"]');
  assert.equal(frostySteps[4].popover.title, '5. Echoes Hold the Plates');
  assert.match(frostySteps[4].popover.description, /Route an echo around a snowy wall/);
});

test('buildSavedAskReply produces distinct, state-aware Normal, Extra, and Beginner answers', () => {
  const base = {
    question: "Why won't the gate open?",
    levelId: 'echo-choir',
    levelIndex: 15,
    levelName: 'The Echo Choir',
    objective: 'Play the bells in order: C, then G, then E. Then go through the gate.',
    hint: 'Walk to the C bell and press R.',
    santaIntro: 'The bells need to play C, then G, then E.',
    challenge: 'Ring C, G, E with echoes',
    melody: ['C', 'G', 'E'],
    melodyProgress: 1,
    echoCount: 1,
    minEchoes: 2,
    playerPosition: { x: 2, y: 1 },
    gates: [{ id: 1, open: false, requiresPlates: ['A'], requiresSwitches: [], requiresMelody: true }],
    plates: [{ id: 'A', active: false }],
    switches: [],
    mistakes: 1,
    priorQuestions: ['How do the bells work?'],
  };

  const normal = buildSavedAskReply({ ...base, mode: 'normal' });
  const extra = buildSavedAskReply({ ...base, mode: 'extra' });
  const beginner = buildSavedAskReply({ ...base, mode: 'beginner' });

  assert.equal(new Set([normal, extra, beginner]).size, 3);
  assert.ok(extra.length > normal.length);
  assert.match(normal, /Saved hint/);
  assert.match(normal, /plate A held/);
  assert.match(extra, /Saved hint \(detailed\)/);
  assert.match(extra, /Gate 1 is still locked/);
  assert.match(extra, /bells played in order \(C \u2192 G \u2192 E\)/);
  assert.match(extra, /\(2, 1\)/);
  assert.match(extra, /1 of 2 needed echoes/);
  assert.match(extra, /0\/1 gates open/);
  assert.match(extra, /1 mistake recorded/);
  assert.match(extra, /G is next/);
  assert.match(beginner, /walk onto the G bell/);
  assert.match(beginner, /Tell me when you finish that step/);
  assert.doesNotMatch(beginner, /plate A held/);

  const beginnerStart = buildSavedAskReply({
    ...base,
    mode: 'beginner',
    melodyProgress: 0,
    echoCount: 0,
    question: 'What now?',
  });
  assert.match(beginnerStart, /walk all the way onto the C bell/);
  assert.match(beginnerStart, /one step at a time/);

  for (const mode of ['normal', 'extra', 'beginner']) {
    const remembered = buildSavedAskReply({ ...base, mode, question: 'What did I ask you before?' });
    assert.match(remembered, /How do the bells work\?/);
    assert.doesNotMatch(remembered, /gate is still locked/);
  }

  const savedGenerated = buildSavedAskReply({
    question: 'Why am I here?',
    mode: 'normal',
    levelId: 'reverse-hymn',
    levelName: 'Reverse Hymn',
    objective: 'Hold plate A and ring G, then E, then C to open gate 1.',
    hint: 'Hold plate A with echo 1. Send echo 2 to ring G.',
    santaIntro: 'A song sung backwards!',
    challenge: 'Sing G \u2192 E \u2192 C while holding plate A',
    melody: ['G', 'E', 'C'],
  });
  assert.match(savedGenerated, /A song sung backwards!/);
  assert.match(savedGenerated, /Hold plate A and ring G/);

  const allBellsDone = buildSavedAskReply({
    ...base,
    mode: 'normal',
    question: 'Which bell comes next?',
    melodyProgress: 3,
    gates: [{ id: 1, open: true, requiresPlates: [], requiresSwitches: [], requiresMelody: true }],
  });
  assert.match(allBellsDone, /every bell has sung/i);

  const echoHint = buildSavedAskReply({
    ...base,
    mode: 'normal',
    question: 'How do echoes work?',
    echoCount: 0,
    melody: [],
  });
  assert.match(echoHint, /You have 0 echoes so far/);
});

test('backend client uses same-origin config, session memory, hints, progress, and honest voice errors', async () => {
  assert.equal(resolveApiBaseUrl('http://api.test/'), 'http://api.test');
  assert.equal(resolveAiEndpoint('http://api.test/api/santa/dialogue/'), 'http://api.test/api/santa/dialogue/');
  assert.equal(resolveVoiceEndpoint('http://api.test/api/santa/voice/'), 'http://api.test/api/santa/voice/');

  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, method: init.method || 'GET', body });
    if (url.endsWith('/api/sessions/')) return jsonResponse({ id: 'session-123' }, { status: 201 });
    if (url.endsWith('/api/santa/ask/')) {
      return jsonResponse({ text: 'Live reply from Santa about plate A.', provider: 'groq', is_live_ai: true });
    }
    if (url.endsWith('/api/santa/hint/')) {
      return jsonResponse({ text: 'Saved hint about plate A.', provider: 'script-fallback', is_live_ai: false });
    }
    if (url.includes('/progress/')) return jsonResponse({ current_level_id: 'reverse-hymn' });
    throw new Error(`Unexpected URL ${url}`);
  };

  const client = createBackendClient({ baseUrl: 'http://api.test/', fetch: fetchImpl });
  assert.equal(client.isConfigured(), true);
  assert.equal(client.getBaseUrl(), 'http://api.test');
  assert.equal(client.getDialogueUrl(), 'http://api.test/api/santa/dialogue/');
  assert.equal(client.getVoiceUrl(), 'http://api.test/api/santa/voice/');

  const ask = await client.askSanta({
    levelId: 'reverse-hymn',
    question: '  Why is the gate locked?  ',
    guidanceMode: 'extra',
    progress: { turn: 4, echo_count: 1, melody_progress: 0 },
  });
  assert.equal(ask.ok, true);
  assert.equal(ask.data.provider, 'groq');
  assert.equal(calls[0].url, 'http://api.test/api/sessions/');
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(calls[0].body, { guidance_mode: 'extra' });
  assert.equal(calls[1].url, 'http://api.test/api/santa/ask/');
  assert.equal(calls[1].body.session_id, 'session-123');
  assert.equal(calls[1].body.level_id, 'reverse-hymn');
  assert.equal(calls[1].body.question, 'Why is the gate locked?');
  assert.equal(calls[1].body.guidance_mode, 'extra');
  assert.deepEqual(calls[1].body.progress, { turn: 4, echo_count: 1, melody_progress: 0 });

  const hint = await client.requestHint({
    levelId: 'reverse-hymn',
    guidanceMode: 'beginner',
    progress: { turn: 4 },
  });
  assert.equal(hint.ok, true);
  assert.equal(calls.length, 3);
  assert.equal(calls[2].url, 'http://api.test/api/santa/hint/');
  assert.equal(calls[2].body.session_id, 'session-123');
  assert.equal(calls[2].body.guidance_mode, 'beginner');

  const synced = await client.syncProgress({ current_level_id: 'reverse-hymn', current_level_index: 16 });
  assert.equal(synced.ok, true);
  assert.equal(calls[3].url, 'http://api.test/api/sessions/session-123/progress/');
  assert.equal(calls[3].method, 'PUT');

  const voicePayloads = [];
  const voiceClient = createBackendClient({
    baseUrl: 'http://api.test',
    fetch: async (url, init) => {
      voicePayloads.push({ url, body: JSON.parse(init.body) });
      return {
        ok: true,
        status: 200,
        headers: { get: (key) => (key === 'X-Santa-TTS-Provider' ? 'openai' : key === 'X-Santa-TTS-Cached' ? '0' : null) },
        blob: async () => ({ size: 5 }),
      };
    },
  });
  const voice = await voiceClient.synthesizeVoice({
    text: 'x'.repeat(450),
    mood: 'happy',
    clipKey: 'ask:reverse-hymn:normal:1',
  });
  assert.equal(voice.ok, true);
  assert.equal(voice.provider, 'openai');
  assert.equal(voice.cached, false);
  assert.equal(voicePayloads[0].url, 'http://api.test/api/santa/voice/');
  assert.equal(voicePayloads[0].body.text.length, 400);
  assert.equal(voicePayloads[0].body.mood, 'happy');
  assert.equal(voicePayloads[0].body.clip_key, 'ask:reverse-hymn:normal:1');

  const failedVoice = await createBackendClient({
    baseUrl: 'http://api.test',
    fetch: async () => ({
      ok: false,
      status: 503,
      headers: { get: () => null },
      json: async () => ({ provider: 'tts-failed', message: 'Voice failed. Subtitles are shown instead.' }),
    }),
  }).synthesizeVoice({ text: 'Hello from Santa' });
  assert.equal(failedVoice.ok, false);
  assert.equal(failedVoice.provider, 'tts-failed');
  assert.match(failedVoice.message, /Subtitles are shown instead/);

  const emptyVoice = await createBackendClient({
    baseUrl: 'http://api.test',
    fetch: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      blob: async () => ({ size: 0 }),
    }),
  }).synthesizeVoice({ text: 'Hello from Santa' });
  assert.equal(emptyVoice.ok, false);
  assert.match(emptyVoice.message, /empty audio/);

  const networkVoice = await createBackendClient({
    baseUrl: 'http://api.test',
    fetch: async () => { throw new TypeError('offline'); },
  }).synthesizeVoice({ text: 'Hello from Santa' });
  assert.equal(networkVoice.ok, false);
  assert.equal(networkVoice.networkError, true);
  assert.match(networkVoice.message, /Could not reach/);

  const previousFetch = globalThis.fetch;
  globalThis.fetch = undefined;
  try {
    const offline = createBackendClient({ baseUrl: '' });
    assert.equal(offline.isConfigured(), false);
    const offlineAsk = await offline.askSanta({ levelId: 'first-echo', question: 'Help?' });
    assert.equal(offlineAsk.ok, false);
    assert.equal(offlineAsk.unconfigured, true);
    const offlineVoice = await offline.synthesizeVoice({ text: 'Hello' });
    assert.equal(offlineVoice.ok, false);
    assert.equal(offlineVoice.unconfigured, true);
    assert.match(offlineVoice.message, /subtitles/i);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('santa storyteller reports provider/source for live AI and saved fallbacks, and skip stays honest', async () => {
  const live = createSantaStoryteller({
    aiEndpoint: 'http://api.test/api/santa/dialogue/',
    fetch: async (url, init) => {
      const body = JSON.parse(init.body);
      assert.equal(url, 'http://api.test/api/santa/dialogue/');
      assert.equal(body.level_id, 'reverse-hymn');
      assert.equal(body.guidance_mode, 'beginner');
      return jsonResponse({ text: 'Live Santa reply for Reverse Hymn and its bells.', provider: 'groq', mood: 'warm' });
    },
    voiceMuted: true,
    allowBrowserSpeech: false,
  });
  const updates = [];
  const liveResult = await live.requestDialogue(
    { levelId: 'reverse-hymn', levelIndex: 16, type: 'intro', guidanceMode: 'beginner' },
    (update) => updates.push(update),
  );
  assert.equal(liveResult.provider, 'groq');
  assert.equal(liveResult.isLiveAi, true);
  assert.equal(liveResult.source, 'ai');
  assert.equal(liveResult.mood, 'warm');
  assert.equal(liveResult.text, 'Live Santa reply for Reverse Hymn and its bells.');
  assert.ok(updates.length >= 2);
  assert.equal(updates[0].isLiveAi, false);
  assert.equal(updates[0].provider, 'script-fallback');
  assert.equal(updates[updates.length - 1].isLiveAi, true);
  assert.equal(live.getVoiceError(), '');

  const fallback = createSantaStoryteller({
    aiEndpoint: 'http://api.test/api/santa/dialogue/',
    fetch: async () => jsonResponse({ error: 'unavailable' }, { ok: false, status: 503 }),
    voiceMuted: true,
    allowBrowserSpeech: false,
  });
  const fallbackResult = await fallback.requestDialogue({
    levelId: 'reverse-hymn',
    levelIndex: 16,
    type: 'intro',
    guidanceMode: 'normal',
  });
  assert.equal(fallbackResult.provider, 'script-fallback');
  assert.equal(fallbackResult.isLiveAi, false);
  assert.equal(fallbackResult.source, 'script');
  assert.equal(fallbackResult.text, SANTA_LEVEL_INTROS['reverse-hymn'].text);
  assert.equal(fallbackResult.mood, 'warm');

  fallback.skip();
  assert.equal(fallback.getVoiceStatus(), 'text-only');
  assert.match(fallback.getVoiceError(), /Voice skipped/);
  assert.match(fallback.getVoiceError(), /subtitles stay on screen/i);
  assert.equal(fallback.getVoiceProvider(), '');
});

test('all 25 campaign levels + title have unique intros, registered Kokoro MP3s on disk, and strict clip-text matching', () => {
  const audioDir = path.resolve(process.cwd(), 'public', 'audio', 'santa');
  assert.equal(SANTA_VOICE_FILES['title:intro'], 'title-intro.mp3');
  assert.notEqual(SANTA_VOICE_FILES['title:intro'], SANTA_VOICE_FILES['greeting:ho-ho-ho']);
  assert.equal(fs.existsSync(path.join(audioDir, 'title-intro.mp3')), true, 'Missing title-intro.mp3');
  assert.ok(fs.statSync(path.join(audioDir, 'title-intro.mp3')).size > 10000);
  assert.equal(SANTA_VOICE_TEXTS['title:intro'], SANTA_SCRIPTS.title.intro);
  assert.equal(getExpectedClipText('title:intro'), SANTA_SCRIPTS.title.intro);
  assert.equal(doesClipMatchText('title:intro', SANTA_SCRIPTS.title.intro), true);
  assert.equal(doesClipMatchText('title:intro', 'Ho ho ho!'), false);
  assert.equal(normalizeDialogueForClipMatch('  A\u2019s   \u201ctest\u201d  '), 'A\'s "test"');

  const seenIntros = new Set();
  for (const level of CAMPAIGN_MANIFEST) {
    const clipKey = `intro:${level.id}`;
    const expectedFile = `${level.id}-intro.mp3`;
    assert.equal(SANTA_VOICE_FILES[clipKey], expectedFile, `Missing voice file mapping for ${clipKey}`);
    const mp3Path = path.join(audioDir, expectedFile);
    assert.equal(fs.existsSync(mp3Path), true, `Missing Kokoro MP3 on disk: ${expectedFile}`);
    assert.ok(fs.statSync(mp3Path).size > 10000, `Empty/corrupt Kokoro MP3: ${expectedFile}`);
    const intro = getFallbackDialogue({ levelId: level.id, type: 'intro' });
    assert.ok(intro && intro.length > 20, `Missing intro for ${level.id}`);
    assert.equal(seenIntros.has(intro), false, `Duplicate intro text on ${level.id}`);
    seenIntros.add(intro);
    assert.ok(SANTA_VOICE_TEXTS[clipKey], `Missing SANTA_VOICE_TEXTS entry for ${clipKey}`);
    assert.equal(getExpectedClipText(clipKey), intro, `Expected clip text mismatch for ${clipKey}`);
    assert.equal(doesClipMatchText(clipKey, intro), true, `Expected clip text should match for ${clipKey}`);
    assert.equal(doesClipMatchText(clipKey, 'Custom live AI line that differs from recording.'), false);
  }
});

test('santa.speak plays prerecorded clip only when text matches, never for mismatched live AI text', () => {
  const prevAudio = globalThis.Audio;
  const playedUrls = [];
  class MockAudio {
    constructor(src) {
      this.src = src;
      this.volume = 1;
      this.preload = 'auto';
      playedUrls.push(src);
    }
    play() { return Promise.resolve(); }
    pause() {}
    load() {}
    removeAttribute() {}
  }
  globalThis.Audio = MockAudio;
  try {
    const santa = createSantaStoryteller({
      voiceBaseUrl: './audio/santa/',
      voiceMuted: false,
      allowBrowserSpeech: false,
    });

    // 1. Title intro plays title-intro.mp3 (never ho-ho-ho.mp3)
    santa.speak(SANTA_SCRIPTS.title.intro, 'title:intro', { force: true });
    assert.equal(playedUrls.at(-1), './audio/santa/title-intro.mp3');
    assert.equal(santa.getVoiceStatus(), 'recorded');

    // 2. Exact level intro plays its registered MP3
    santa.speak(SANTA_LEVEL_INTROS['first-echo'].text, 'intro:first-echo', { force: true });
    assert.equal(playedUrls.at(-1), './audio/santa/first-echo-intro.mp3');
    assert.equal(santa.getVoiceStatus(), 'recorded');

    // 3. Mismatched live AI text for the same clipKey must NOT play the prerecorded MP3
    const beforeCount = playedUrls.length;
    santa.speak('Completely different live Groq response about snowflakes.', 'intro:first-echo', { force: true });
    assert.equal(playedUrls.length, beforeCount, 'Mismatched dialogue must not play prerecorded MP3');
    assert.equal(santa.getVoiceStatus(), 'text-only');

    santa.destroy();
  } finally {
    globalThis.Audio = prevAudio;
  }
});
