/**
 * Echoes of Christmas — Santa Storyteller & Natural Voice Module
 *
 * Priority order for Santa's voice:
 *   1. Real local recordings in `./audio/santa/<clipKey>.mp3` (for example the
 *      uploaded `"Ho ho ho!"` clip).
 *   2. Natural server-side TTS via the Django `/api/santa/voice/` endpoint
 *      (OpenAI or ElevenLabs keys stay on the server, never in the browser).
 *      The same audio is cached on the server and in memory to avoid repeats.
 *   3. Optional browser `speechSynthesis` fallback — OFF by default so the game
 *      never silently pretends a robotic OS voice is a natural recording.
 *   4. Always displays crisp readable subtitles using the exact same script.
 *
 * Safety:
 *   - No AI API keys ever exist in browser JavaScript.
 *   - Live AI dialogue and voice go strictly through server endpoints.
 */

import { resolveApiBaseUrl } from './api.js';
import { getActiveAudio } from './audio.js';
import { CAMPAIGN_MANIFEST, LEVEL_BY_ID } from '../game/campaignManifest.js';
import { SANTA_LEVEL_INTROS } from './santaLevelIntros.js';

const VOICE_MUTE_KEY = 'echoes-of-christmas-santa-voice-muted';
const VOICE_VOL_KEY = 'echoes-of-christmas-santa-voice-vol';
const BROWSER_TTS_KEY = 'echoes-of-christmas-santa-browser-tts';

// Shared live pose state so Canvas Santa, UI Santa portrait, and speech stay in sync.
let sharedSantaPose = { pose: 'idle', until: 0 };

export function setSantaPose(pose = 'idle', durationMs = 0) {
  const safePose = String(pose || 'idle');
  const until = durationMs > 0 ? Date.now() + durationMs : 0;
  sharedSantaPose = { pose: safePose, until };
}

export function getSantaPose() {
  if (sharedSantaPose.until > 0 && Date.now() > sharedSantaPose.until) {
    sharedSantaPose = { pose: 'idle', until: 0 };
  }
  return sharedSantaPose.pose;
}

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

/**
 * Verified, puzzle-accurate Santa story scripts for every level.
 * Written in short, simple, everyday English.
 */
export const SANTA_SCRIPTS = Object.freeze({
  title: {
    intro:
      'Ho ho — oh dear! Mistlewick’s Great Everlight went dark tonight, and the whole village is cold. Only your glowing echoes can help me light it again. Ready to lend a hand?',
  },
  'first-echo': {
    name: 'The First Echo',
    objective: 'Reach the Christmas tree beyond the gate.',
    mechanics: ['pressure-plate', 'gate', 'echo', 'rewind'],
    intro:
      'Mistlewick is so quiet tonight. That gate will only stay open while someone stands on plate A. Walk onto the plate, press R to rewind, and your ghost will stay there for you!',
    hint:
      'Walk onto plate A and press R. Your ghost will repeat your walk and hold the gate open. Then walk straight through to the tree!',
    progressEcho:
      'Look at that — your very first echo! Follow its lead while it holds plate A open.',
    progressBlocked:
      'That path is blocked. Check what the glowing gate lock needs, then try a different step.',
    progressGate:
      'Click! The brass gate swung right open. Hurry over to the glowing tree!',
    victory:
      'Wonderful! You brought your first little echo to life. Next up is Frosty Detour — a snowy lane with a clever detour!',
  },
  'two-hands': {
    name: 'Two Hands',
    objective: 'Reach the tree beyond the two-plate gate.',
    mechanics: ['pressure-plate', 'two-plate-gate', 'echo', 'rewind'],
    intro:
      'Oh, what a clever lock! Plate A opens the first gate, but the last gate needs BOTH plate A and plate B held at once. One echo on A, one on B — teamwork!',
    hint:
      'First leave an echo on plate A. Rewind, pass gate 1, and stand on plate B. Rewind again so both echoes hold the two-plate gate open for you.',
    progressEcho:
      'Ho ho, lovely! Each echo remembers its post. Keep building your little team!',
    progressBlocked:
      'That way is blocked. That gate needs every linked plate held at the same time.',
    progressGate:
      'Both plates are glowing warm and bright! The way to the tree is open!',
    victory:
      'Well done, my friend! Two echoes working together like old elves. Next up is Twin Alcoves!',
  },
  'lantern-grove': {
    name: 'The Lantern in the Grove',
    objective: 'Reach the Christmas tree in the grove.',
    mechanics: ['pressure-plate', 'lantern-switch', 'gate', 'echo', 'rewind'],
    intro:
      'Brr, the grove is frosty! You will see plates A, B, and C, plus a golden lantern K. Light that lantern and hold plate C so the last gate will open.',
    hint:
      'Use echoes to hold plates A and B first. Then walk past gate 2 to reach plate C and lantern K. The lantern stays lit for that try, and an echo can hold plate C while you visit the tree.',
    progressEcho:
      'Splendid! Every echo you leave behind brings the grove one step closer to light.',
    progressLantern:
      'Ooh, feel that warmth! The lantern is glowing now — it stays lit for this try!',
    progressBlocked:
      'Blocked for now! Check which plate or lantern that gate is still waiting for.',
    progressGate:
      'The grove gate is open! Go give that Christmas tree its sparkle back!',
    victory:
      'Oh, my heart is glowing warmer than my cocoa! You guided three echoes through the frosty grove. Next up is Lantern Pass!',
  },
  'echo-choir': {
    name: 'The Echo Choir',
    objective: 'Play the bells in order: C, then G, then E. Then go through the gate.',
    mechanics: ['musical-bells', 'melody-order', 'echo', 'rewind', 'melody-gate'],
    melody: ['C', 'G', 'E'],
    intro:
      'The bells need to play C, then G, then E. But you cannot reach them all in the right order alone. Your ghost can help! Let it play the first note, then you play the next two.',
    hint:
      'Walk to the C bell and press R. Your ghost will repeat your walk. Wait for it to ring C. Then ring G and E yourself.',
    progressEcho:
      'There goes your singing partner! Wait a few turns for your ghost to reach C, then ring G and E.',
    progressMelody1:
      'Lovely C note! One down — ring the G bell next!',
    progressMelody2:
      'Oh, what a sweet G chime! Just the E bell left and the choir gate will open!',
    progressMelodyReset:
      'Oops, wrong bell! No worries at all — start again with the C bell.',
    progressMelodyResetC:
      'That bell came early, but the tune restarted on C! Wait for C to finish, then ring G next.',
    progressBlocked:
      'The choir gate is still locked. Check which bell comes next in C, then G, then E.',
    progressGate:
      'Hark! All three bells sang together and opened the gate! Walk through to finish our Christmas song!',
    victory:
      'Ho ho ho! Did you hear that? You and your echoes sang Christmas right back to Mistlewick! Next up is Reverse Hymn!',
  },
  victory: {
    victory:
      'Look up! Every window, every bell, and the Great Everlight shine bright again. Remember what we learned tonight: no one lights the tree alone. Merry Christmas, my friend!',
  },
});

/**
 * Exact expected local voice filenames inside `public/audio/santa/`.
 * Every story line in `SANTA_SCRIPTS` has its own dedicated MP3 filename.
 * Generate them during development with `scripts/generate-santa-voices.mjs`
 * (using server/dev env keys — never Vite browser keys).
 *
 * `greeting:ho-ho-ho` keeps the user's real uploaded `ho-ho-ho.mp3` recording.
 * When a story clip file is not present yet, subtitles display cleanly without
 * pretending audio played.
 */
const levelIntroVoiceFiles = Object.fromEntries(
  Object.entries(SANTA_LEVEL_INTROS).map(([id, intro]) => [`intro:${id}`, intro.audioFile]),
);

export const SANTA_VOICE_FILES = Object.freeze({
  'greeting:ho-ho-ho': 'ho-ho-ho.mp3',
  'title:intro': 'title-intro.mp3',
  ...levelIntroVoiceFiles,
  'hint:first-echo': 'first-echo-hint.mp3',
  'encouragement:first-echo:progressEcho': 'first-echo-progress-echo.mp3',
  'encouragement:first-echo:progressGate': 'first-echo-progress-gate.mp3',
  'victory:first-echo': 'first-echo-victory.mp3',
  'hint:two-hands': 'two-hands-hint.mp3',
  'encouragement:two-hands:progressEcho': 'two-hands-progress-echo.mp3',
  'encouragement:two-hands:progressGate': 'two-hands-progress-gate.mp3',
  'victory:two-hands': 'two-hands-victory.mp3',
  'hint:lantern-grove': 'lantern-grove-hint.mp3',
  'encouragement:lantern-grove:progressEcho': 'lantern-grove-progress-echo.mp3',
  'encouragement:lantern-grove:progressLantern': 'lantern-grove-progress-lantern.mp3',
  'encouragement:lantern-grove:progressGate': 'lantern-grove-progress-gate.mp3',
  'victory:lantern-grove': 'lantern-grove-victory.mp3',
  'hint:echo-choir': 'echo-choir-hint.mp3',
  'encouragement:echo-choir:progressEcho': 'echo-choir-progress-echo.mp3',
  'encouragement:echo-choir:progressMelody1': 'echo-choir-note-c.mp3',
  'encouragement:echo-choir:progressMelody2': 'echo-choir-note-g.mp3',
  'encouragement:echo-choir:progressMelodyReset': 'echo-choir-melody-reset.mp3',
  'encouragement:echo-choir:progressMelodyResetC': 'echo-choir-melody-reset-c.mp3',
  'encouragement:first-echo:progressBlocked': 'first-echo-blocked.mp3',
  'encouragement:two-hands:progressBlocked': 'two-hands-blocked.mp3',
  'encouragement:lantern-grove:progressBlocked': 'lantern-grove-blocked.mp3',
  'encouragement:echo-choir:progressBlocked': 'echo-choir-blocked.mp3',
  'encouragement:echo-choir:progressGate': 'echo-choir-gate.mp3',
  'victory:echo-choir': 'echo-choir-victory.mp3',
  'campaignVictory:victory': 'campaign-victory.mp3',
});

/**
 * Exact spoken text for each prerecorded clip. A local recording only plays
 * when the requested line matches this text, so live AI or edited dialogue can
 * never play an unrelated prerecorded recording just because a clip key exists.
 */
export const SANTA_VOICE_TEXTS = Object.freeze({
  'greeting:ho-ho-ho': 'Ho ho ho!',
  'title:intro': SANTA_SCRIPTS.title.intro,
  ...Object.fromEntries(
    Object.entries(SANTA_LEVEL_INTROS).map(([id, intro]) => [`intro:${id}`, intro.text]),
  ),
});

function normalizeVoiceText(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

export function normalizeDialogueForClipMatch(text) {
  return String(text ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getExpectedClipText(clipKey) {
  if (!clipKey || typeof clipKey !== 'string') return '';
  if (clipKey === 'greeting:ho-ho-ho') return 'Ho ho ho!';
  if (clipKey === 'title:intro') return SANTA_SCRIPTS.title.intro;
  if (clipKey === 'campaignVictory:victory') return SANTA_SCRIPTS.victory.victory;

  const parts = clipKey.split(':');
  const [type, key, progressTag] = parts;
  if (!type || !key) return '';
  return getFallbackDialogue({
    levelId: key,
    type,
    progressTag: progressTag || '',
  });
}

export function doesClipMatchText(clipKey, displayedText) {
  const expected = normalizeDialogueForClipMatch(getExpectedClipText(clipKey));
  const actual = normalizeDialogueForClipMatch(displayedText);
  return Boolean(expected && actual && expected === actual);
}

const LEVEL_ORDER = CAMPAIGN_MANIFEST.map((lvl) => lvl.id);

export function resolveLevelKey(levelId, levelIndex = 0) {
  if (levelId && (SANTA_SCRIPTS[levelId] || LEVEL_BY_ID[levelId])) return levelId;
  return LEVEL_ORDER[levelIndex] || 'first-echo';
}

export function resolveAiEndpoint(explicitEndpoint) {
  if (typeof explicitEndpoint === 'string' && explicitEndpoint.trim()) {
    return explicitEndpoint.trim();
  }
  try {
    const viteEnv = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
    const url = viteEnv?.VITE_SANTA_API_URL;
    if (typeof url === 'string' && url.trim()) return url.trim();
  } catch { /* ignore */ }
  const base = resolveApiBaseUrl();
  if (base) return `${base}/api/santa/dialogue/`;
  if (typeof window !== 'undefined') return '/api/santa/dialogue/';
  return '';
}

export function resolveVoiceEndpoint(explicitEndpoint) {
  if (typeof explicitEndpoint === 'string' && explicitEndpoint.trim()) {
    return explicitEndpoint.trim();
  }
  const base = resolveApiBaseUrl();
  if (base) return `${base}/api/santa/voice/`;
  if (typeof window !== 'undefined') return '/api/santa/voice/';
  return '';
}

export function describeProvider(provider) {
  const normalized = String(provider || '').toLowerCase();
  if (normalized === 'groq' || normalized === 'openai') {
    return { isLiveAi: true, source: 'ai', label: `Live AI · ${normalized === 'groq' ? 'Groq' : 'OpenAI'}` };
  }
  if (normalized === 'safety-guard') {
    return { isLiveAi: false, source: 'script', label: 'Saved safety reply' };
  }
  return { isLiveAi: false, source: 'script', label: 'Saved hint · not live AI' };
}

export function buildDialoguePayload(context = {}) {
  const key = resolveLevelKey(context.levelId, context.levelIndex);
  const snapshot = context.progress && typeof context.progress === 'object' ? context.progress : {};
  const recentMoves = Array.isArray(snapshot.recent_moves)
    ? snapshot.recent_moves.slice(-20)
    : [];
  const recentMistakes = Array.isArray(snapshot.recent_mistakes)
    ? snapshot.recent_mistakes.slice(-10)
    : [];
  return {
    level_id: key,
    type: context.type || 'intro',
    progress_tag: context.progressTag || '',
    guidance_mode: context.guidanceMode || 'normal',
    progress: {
      turn: Number(snapshot.turn ?? context.turn ?? 0),
      echo_count: Number(snapshot.echo_count ?? context.echoCount ?? 0),
      melody_progress: Number(snapshot.melody_progress ?? context.melodyProgress ?? 0),
      attempts: Number(snapshot.attempts ?? 1),
      rewinds: Number(snapshot.rewinds ?? 0),
      mistakes: Number(snapshot.mistakes ?? 0),
      time_spent_seconds: Number(snapshot.time_spent_seconds ?? 0),
      gates_open: snapshot.gates_open || {},
      plates_active: snapshot.plates_active || {},
      switches_latched: snapshot.switches_latched || {},
      player_position: snapshot.player_position || null,
      recent_moves: recentMoves,
      recent_mistakes: recentMistakes,
    },
  };
}

export function getFallbackDialogue({
  levelId = '',
  levelIndex = 0,
  type = 'intro',
  progressTag = '',
} = {}) {
  if (type === 'title') return SANTA_SCRIPTS.title.intro;
  if (type === 'campaignVictory') return SANTA_SCRIPTS.victory.victory;

  const key = resolveLevelKey(levelId, levelIndex);
  const script = SANTA_SCRIPTS[key];
  const manifest = LEVEL_BY_ID[key];

  // All 25 campaign rooms use their own handcrafted intro and matching Kokoro
  // recording. The four original chapter openers are preserved in that text.
  if (type === 'intro') {
    const campaignIntro = SANTA_LEVEL_INTROS[key];
    if (campaignIntro) return campaignIntro.text;
  }

  if (!script && manifest) {
    if (type === 'hint') return manifest.hint;
    if (type === 'victory') {
      return `Wonderful! You solved ${manifest.title}. Ready for the next glowing trail?`;
    }
    if (type === 'encouragement') {
      const firstNote = Array.isArray(manifest.melody) && manifest.melody.length > 0
        ? String(manifest.melody[0]).toUpperCase()
        : '';
      if (progressTag === 'progressMelodyReset') {
        return firstNote
          ? `Oops, wrong bell! Start again from the first note, ${firstNote}.`
          : 'Oops, wrong bell! Start again from the first note of the song.';
      }
      if (progressTag === 'progressMelodyResetC') {
        return `That bell came early, but the tune restarted on ${firstNote || 'the first note'}! Wait for it to finish, then ring the next bell.`;
      }
      if (progressTag === 'progressMelody1') {
        const nextNote = manifest.melody?.[1] ? String(manifest.melody[1]).toUpperCase() : '';
        return nextNote
          ? `Lovely ${firstNote} note! One down — ring the ${nextNote} bell next!`
          : `Lovely ${firstNote || 'first'} note! Keep the tune going!`;
      }
      if (progressTag === 'progressMelody2') {
        const lastNote = manifest.melody?.[2] ? String(manifest.melody[2]).toUpperCase() : '';
        return lastNote
          ? `What a sweet chime! Just the ${lastNote} bell left!`
          : 'What a sweet chime! Keep the tune going!';
      }
      if (progressTag === 'progressGate') return 'Click! The brass gate swung open. Walk right through to the tree!';
      if (progressTag === 'progressLantern') return 'Warm and bright! The lantern stays lit for this try!';
      if (progressTag === 'progressEcho') return 'Nice echo! Follow its lead while it holds its post.';
      if (progressTag === 'progressBlocked') {
        return `That way is blocked. ${manifest.challenge || manifest.hint || 'Check what the glowing gate lock needs.'}`;
      }
      return manifest.hint;
    }
    return manifest.santaIntro || manifest.objective;
  }

  if (!script) return SANTA_SCRIPTS['first-echo'].intro;

  if (type === 'hint') return script.hint;
  if (type === 'victory') return script.victory;
  if (type === 'encouragement') {
    if (progressTag && script[progressTag]) return script[progressTag];
    return script.progressEcho || script.progressGate || script.hint;
  }
  return script.intro;
}

function sanitizeAiLine(text) {
  if (typeof text !== 'string') return '';
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length < 12 || cleaned.length > 360) return '';
  return cleaned;
}

export function createSantaStoryteller(options = {}) {
  const endpoint = resolveAiEndpoint(options.aiEndpoint);
  const fetchImpl = options.fetch || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 6000;
  const voiceBaseUrl = options.voiceBaseUrl || './audio/santa/';
  const voiceManifest = options.voiceManifest || SANTA_VOICE_FILES;
  const voiceTexts = options.voiceTexts || SANTA_VOICE_TEXTS;
  const voiceEndpoint = resolveVoiceEndpoint(options.voiceEndpoint);
  const cache = new Map();
  const missingClipKeys = new Set();
  const ttsBlobCache = new Map();
  const onVoiceStatus = typeof options.onVoiceStatus === 'function' ? options.onVoiceStatus : null;

  let voiceMuted = Boolean(options.voiceMuted ?? loadBool(VOICE_MUTE_KEY, false));
  let voiceVolume = options.voiceVolume ?? loadNumber(VOICE_VOL_KEY, 0.92);
  // IMPORTANT: Browser speechSynthesis is OFF by default so we never silently
  // play a robotic OS voice pretending it's a natural Santa recording.
  let allowBrowserSpeech = Boolean(options.allowBrowserSpeech ?? loadBool(BROWSER_TTS_KEY, false));

  let currentLine = '';
  let currentClipKey = 'title:intro';
  let currentSource = 'script';
  let currentProvider = 'script-fallback';
  let lastVoiceStatus = 'text-only'; // 'loading' | 'recorded' | 'tts' | 'browser-fallback' | 'text-only'
  let lastVoiceError = '';
  let lastVoiceProvider = '';
  let activeRequestId = 0;
  let speechToken = 0;
  let activeAudioEl = null;
  let activeTtsAbortController = null;
  let activeAbortController = null;
  let activeClipKey = '';
  let activeLine = '';
  let lastSkippedClipKey = '';
  let pendingAutoSpeak = null; // { line, clipKey, mood, options } queued when browser blocks autoplay
  let unlockListenerAttached = false;
  let speaking = false;
  let destroyed = false;

  function notifyVoiceStatus() {
    if (!onVoiceStatus) return;
    try {
      onVoiceStatus({
        status: lastVoiceStatus,
        error: lastVoiceError,
        provider: lastVoiceProvider,
        speaking,
      });
    } catch { /* ignore listener errors */ }
  }

  function setVoiceStatus(status, error = '') {
    const changed = lastVoiceStatus !== status || lastVoiceError !== error;
    lastVoiceStatus = status;
    lastVoiceError = error || '';
    if (changed) notifyVoiceStatus();
  }

  const hasSpeech = () =>
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance === 'function';

  function hasHtmlAudio() {
    return typeof Audio === 'function';
  }

  function detachUnlockListener() {
    if (!unlockListenerAttached || typeof window === 'undefined') return;
    unlockListenerAttached = false;
    window.removeEventListener('pointerdown', onFirstGestureForVoice, true);
    window.removeEventListener('keydown', onFirstGestureForVoice, true);
  }

  function onFirstGestureForVoice(e) {
    detachUnlockListener();
    const target = e?.target;
    if (target && typeof target.closest === 'function') {
      if (target.closest('[data-action="santa-skip"], [data-action="santa-welcome-skip"], [data-action="santa-welcome-replay"]')) {
        pendingAutoSpeak = null;
        return;
      }
      if (target.closest('[data-action="santa-voice"], [data-action="santa-replay"]')) {
        return;
      }
    }
    const pending = pendingAutoSpeak;
    pendingAutoSpeak = null;
    if (!pending || destroyed || voiceMuted) return;
    if (pending.clipKey && pending.clipKey === lastSkippedClipKey) return;
    speak(pending.line, pending.clipKey, {
      ...(pending.options || {}),
      force: true,
      mood: pending.mood,
    });
  }

  function queueAutoSpeakOnGesture(line, clipKey, mood = 'warm', options = {}) {
    if (destroyed || voiceMuted || typeof window === 'undefined') return;
    pendingAutoSpeak = { line, clipKey, mood, options };
    if (!unlockListenerAttached) {
      unlockListenerAttached = true;
      window.addEventListener('pointerdown', onFirstGestureForVoice, { passive: true, capture: true });
      window.addEventListener('keydown', onFirstGestureForVoice, { passive: true, capture: true });
    }
  }

  function pickWarmVoice() {
    if (!hasSpeech()) return null;
    try {
      const voices = window.speechSynthesis.getVoices?.() || [];
      const en = voices.filter((v) => /^en/i.test(v.lang));
      const preferred = en.find((v) =>
        /daniel|george|arthur|oliver|natural|neural|google uk english male/i.test(v.name)
      );
      return preferred || en[0] || voices[0] || null;
    } catch {
      return null;
    }
  }

  const voiceRequest = typeof options.voiceRequest === 'function'
    ? options.voiceRequest
    : (voiceEndpoint && fetchImpl
        ? async ({ text, mood, clipKey, signal }) => {
            try {
              const resp = await fetchImpl(voiceEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: String(text).slice(0, 400), mood, clip_key: String(clipKey || '').slice(0, 128) }),
                signal,
              });
              if (!resp.ok) {
                const data = await resp.json().catch(() => null);
                return {
                  ok: false,
                  status: resp.status,
                  provider: data?.provider || 'unavailable',
                  message: data?.message || 'Santa\'s natural voice is unavailable right now. Subtitles are shown instead.',
                };
              }
              const blob = await resp.blob();
              if (!blob || blob.size === 0) {
                return { ok: false, provider: 'unavailable', message: 'The voice service returned empty audio. Subtitles are shown instead.' };
              }
              return {
                ok: true,
                blob,
                provider: resp.headers?.get?.('X-Santa-TTS-Provider') || 'server-tts',
                cached: resp.headers?.get?.('X-Santa-TTS-Cached') === '1',
              };
            } catch (err) {
              if (signal?.aborted || err?.name === 'AbortError') {
                return { ok: false, aborted: true, message: 'Voice request cancelled.' };
              }
              return { ok: false, networkError: true, message: 'Could not reach Santa\'s voice service. Subtitles are shown instead.' };
            }
          }
        : null);

  function releaseAudioElement(el) {
    if (!el) return;
    try {
      el.onplay = null;
      el.onended = null;
      el.onerror = null;
      el.pause();
      el.currentTime = 0;
      if (typeof el.removeAttribute === 'function') el.removeAttribute('src');
      else el.src = '';
      if (typeof el.load === 'function') el.load();
    } catch { /* ignore */ }
    if (el._eocObjectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try { URL.revokeObjectURL(el._eocObjectUrl); } catch { /* ignore */ }
    }
  }

  function restorePoseIfSpeaking() {
    const cur = getSantaPose();
    if (cur === 'talking' || cur === 'pointing' || cur === 'thinking') {
      setSantaPose('idle', 0);
    }
  }

  function stopSpeaking({ keepPending = false } = {}) {
    speechToken += 1;
    speaking = false;
    activeClipKey = '';
    activeLine = '';
    if (!keepPending) {
      pendingAutoSpeak = null;
      detachUnlockListener();
    }
    if (activeTtsAbortController) {
      try { activeTtsAbortController.abort(); } catch { /* ignore */ }
      activeTtsAbortController = null;
    }
    const prevEl = activeAudioEl;
    activeAudioEl = null;
    if (prevEl) {
      releaseAudioElement(prevEl);
    }
    if (hasSpeech()) {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }
    getActiveAudio()?.setSpeechDucking?.(false);
    restorePoseIfSpeaking();
    notifyVoiceStatus();
  }

  function abortPendingRequest() {
    if (activeAbortController) {
      try { activeAbortController.abort(); } catch { /* ignore */ }
      activeAbortController = null;
    }
  }

  function skip() {
    activeRequestId += 1;
    abortPendingRequest();
    lastSkippedClipKey = currentClipKey || activeClipKey || '';
    stopSpeaking();
    lastVoiceProvider = '';
    setVoiceStatus('text-only', 'Voice skipped — subtitles stay on screen.');
  }

  function finishSpeech(token) {
    if (token !== undefined && token !== speechToken) return;
    speaking = false;
    activeClipKey = '';
    activeLine = '';
    activeAudioEl = null;
    activeTtsAbortController = null;
    getActiveAudio()?.setSpeechDucking?.(false);
    restorePoseIfSpeaking();
    notifyVoiceStatus();
  }

  function speakWithBrowserFallback(line, clipKey, token, failureMessage = '') {
    if (token !== speechToken || destroyed || voiceMuted) return false;
    if (!allowBrowserSpeech || !hasSpeech()) {
      setVoiceStatus('text-only', failureMessage || 'Natural voice is off for this browser. Subtitles are shown instead.');
      return false;
    }
    try {
      const utter = new window.SpeechSynthesisUtterance(line);
      const voice = pickWarmVoice();
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang || 'en-US';
      utter.rate = 0.94;
      utter.pitch = 0.92;
      utter.volume = voiceVolume;
      const markSpeaking = () => {
        if (token !== speechToken || destroyed || voiceMuted) return;
        speaking = true;
        activeClipKey = clipKey;
        activeLine = line;
        lastVoiceProvider = 'browser-speech';
        setVoiceStatus('browser-fallback', '');
        getActiveAudio()?.setSpeechDucking?.(true);
      };
      utter.onstart = markSpeaking;
      utter.onend = () => finishSpeech(token);
      utter.onerror = () => {
        if (token !== speechToken) return;
        finishSpeech(token);
        setVoiceStatus('text-only', 'The device voice stopped unexpectedly. Subtitles are shown instead.');
      };
      speaking = true;
      activeClipKey = clipKey;
      activeLine = line;
      lastVoiceProvider = 'browser-speech';
      setVoiceStatus('browser-fallback', '');
      getActiveAudio()?.setSpeechDucking?.(true);
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      finishSpeech(token);
      setVoiceStatus('text-only', failureMessage || 'The device voice could not start. Subtitles are shown instead.');
      return false;
    }
  }

  async function speakWithServerTts(line, clipKey, token, mood = 'warm') {
    if (token !== speechToken || destroyed || voiceMuted) return false;
    if (!voiceRequest) {
      if (!speakWithBrowserFallback(line, clipKey, token, 'Natural voice service is not configured. Subtitles are shown instead.')) {
        setVoiceStatus('text-only', 'Natural voice service is not configured. Subtitles are shown instead.');
      }
      return false;
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeTtsAbortController = controller;
    activeClipKey = clipKey;
    activeLine = line;
    setVoiceStatus('loading', '');
    try {
      const cacheKey = `${mood}:${line}`;
      let blob = ttsBlobCache.get(cacheKey);
      let provider = lastVoiceProvider || 'server-tts';
      if (!blob) {
        const result = await voiceRequest({ text: line, mood, clipKey, signal: controller?.signal });
        if (token !== speechToken || destroyed || voiceMuted) return false;
        if (!result?.ok || !result.blob) {
          const message = result?.message || 'Santa\'s natural voice is unavailable right now. Subtitles are shown instead.';
          lastVoiceProvider = result?.provider || '';
          if (!speakWithBrowserFallback(line, clipKey, token, message)) {
            setVoiceStatus('text-only', message);
          }
          return false;
        }
        blob = result.blob;
        provider = result.provider || 'server-tts';
        ttsBlobCache.set(cacheKey, blob);
        if (ttsBlobCache.size > 12) {
          const oldestKey = ttsBlobCache.keys().next().value;
          ttsBlobCache.delete(oldestKey);
        }
      }
      if (token !== speechToken || destroyed || voiceMuted) return false;
      if (!hasHtmlAudio() || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        const message = 'This browser cannot play audio clips. Subtitles are shown instead.';
        if (!speakWithBrowserFallback(line, clipKey, token, message)) {
          setVoiceStatus('text-only', message);
        }
        return false;
      }
      const objectUrl = URL.createObjectURL(blob);
      const el = new Audio(objectUrl);
      el._eocObjectUrl = objectUrl;
      el.volume = voiceVolume;
      el.preload = 'auto';
      let failed = false;
      const handleFailure = (err) => {
        if (failed || token !== speechToken || destroyed) return;
        failed = true;
        const failedEl = activeAudioEl;
        activeAudioEl = null;
        if (failedEl) releaseAudioElement(failedEl);
        if (err?.name === 'NotAllowedError') {
          speaking = false;
          activeClipKey = '';
          activeLine = '';
          lastVoiceProvider = '';
          getActiveAudio()?.setSpeechDucking?.(false);
          setVoiceStatus('text-only', 'Tap Replay or the voice button to hear Santa. Subtitles are shown.');
          queueAutoSpeakOnGesture(line, clipKey, mood);
          return;
        }
        const message = 'Could not play Santa\'s natural voice. Subtitles are shown instead.';
        lastVoiceProvider = '';
        if (!speakWithBrowserFallback(line, clipKey, token, message)) {
          setVoiceStatus('text-only', message);
        }
      };
      activeAudioEl = el;
      activeClipKey = clipKey;
      activeLine = line;
      speaking = true;
      lastVoiceProvider = provider;
      getActiveAudio()?.setSpeechDucking?.(true);
      el.onplay = () => {
        if (token !== speechToken || destroyed || voiceMuted) {
          releaseAudioElement(el);
          return;
        }
        speaking = true;
        activeClipKey = clipKey;
        activeLine = line;
        setVoiceStatus('tts', '');
        getActiveAudio()?.setSpeechDucking?.(true);
      };
      el.onended = () => {
        if (token !== speechToken || destroyed) return;
        finishSpeech(token);
      };
      el.onerror = () => handleFailure({ name: 'MediaError' });
      try {
        const playPromise = el.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch((err) => handleFailure(err));
        }
      } catch (err) {
        handleFailure(err);
      }
      return true;
    } catch (err) {
      if (token !== speechToken || destroyed || voiceMuted) return false;
      if (err?.name === 'AbortError' || controller?.signal?.aborted) return false;
      const message = 'Could not reach Santa\'s natural voice service. Subtitles are shown instead.';
      lastVoiceProvider = '';
      if (!speakWithBrowserFallback(line, clipKey, token, message)) {
        setVoiceStatus('text-only', message);
      }
      return false;
    } finally {
      if (activeTtsAbortController === controller) activeTtsAbortController = null;
    }
  }

  /**
   * Speak Santa's line using a real local recording, then natural server TTS,
   * then optional browser speech ONLY if the player opted in.
   * Guarantees at most one voice plays at a time and stale callbacks are ignored.
   */
  function speak(text, clipKeyOverride, speakOptions = {}) {
    const line = String(text ?? currentLine ?? '').trim();
    const clipKey = clipKeyOverride || currentClipKey;
    const force = Boolean(speakOptions?.force);
    const mood = speakOptions?.mood || 'warm';
    const localOnly = Boolean(speakOptions?.localOnly);
    const onStart = typeof speakOptions?.onStart === 'function' ? speakOptions.onStart : null;
    const onEnded = typeof speakOptions?.onEnded === 'function' ? speakOptions.onEnded : null;
    const onFailed = typeof speakOptions?.onFailed === 'function' ? speakOptions.onFailed : null;
    const onBlocked = typeof speakOptions?.onBlocked === 'function' ? speakOptions.onBlocked : null;
    if (!line || voiceMuted || destroyed) return false;
    if (!force && clipKey && clipKey === lastSkippedClipKey) return false;
    if (!force && (speaking || lastVoiceStatus === 'loading') && activeClipKey === clipKey && activeLine === line) {
      return true;
    }

    if (force) {
      lastSkippedClipKey = '';
    }

    currentLine = line;
    if (clipKey) currentClipKey = clipKey;
    stopSpeaking();
    const token = speechToken;

    const fileName = voiceManifest?.[clipKey];
    const expectedText = voiceTexts?.[clipKey];
    const textMatchesRecording = typeof expectedText === 'string'
      && normalizeVoiceText(expectedText) === normalizeVoiceText(line);
    const hasMatchingRecording = Boolean(
      fileName && textMatchesRecording && hasHtmlAudio() && !missingClipKeys.has(clipKey),
    );
    if (!hasMatchingRecording) {
      const noMatchMessage = fileName && !textMatchesRecording
        ? 'This line has no matching prerecorded voice clip. Subtitles are shown instead.'
        : 'No matching Santa voice clip was found. Subtitles are shown instead.';
      if (localOnly) {
        setVoiceStatus('text-only', noMatchMessage);
        if (onFailed) onFailed();
        return false;
      }
      if (voiceRequest) {
        void speakWithServerTts(line, clipKey, token, mood);
        return true;
      }
      return speakWithBrowserFallback(line, clipKey, token, noMatchMessage);
    }

    let fallbackAttempted = false;
    let startNotified = false;
    const notifyStart = () => {
      if (startNotified || token !== speechToken || destroyed) return;
      startNotified = true;
      if (onStart) onStart();
    };
    const handleAudioFailure = (err) => {
      if (token !== speechToken || destroyed || fallbackAttempted) return;
      fallbackAttempted = true;
      const failedEl = activeAudioEl;
      activeAudioEl = null;
      if (failedEl) releaseAudioElement(failedEl);

      if (err?.name === 'NotAllowedError') {
        speaking = false;
        activeClipKey = '';
        activeLine = '';
        lastVoiceProvider = '';
        getActiveAudio()?.setSpeechDucking?.(false);
        setVoiceStatus('text-only', 'Tap Replay or the voice button to hear Santa. Subtitles are shown.');
        notifyVoiceStatus();
        if (onBlocked) onBlocked();
        queueAutoSpeakOnGesture(line, clipKey, mood, {
          localOnly,
          onStart: onStart || undefined,
          onEnded: onEnded || undefined,
          onFailed: onFailed || undefined,
          onBlocked: onBlocked || undefined,
        });
        return;
      }

      missingClipKeys.add(clipKey);
      if (localOnly) {
        setVoiceStatus('text-only', 'No natural Santa voice clip could play. Subtitles are shown instead.');
        finishSpeech(token);
        if (onFailed) onFailed();
        return;
      }
      if (voiceRequest) {
        void speakWithServerTts(line, clipKey, token, mood);
      } else if (!speakWithBrowserFallback(line, clipKey, token, 'No natural Santa voice clip was found. Subtitles are shown instead.')) {
        finishSpeech(token);
      }
    };

    try {
      const url = `${voiceBaseUrl}${fileName}`;
      const el = new Audio(url);
      el.volume = voiceVolume;
      el.preload = 'auto';
      activeAudioEl = el;
      activeClipKey = clipKey;
      activeLine = line;
      speaking = true;
      lastVoiceProvider = 'recorded';
      setVoiceStatus('recorded', '');
      getActiveAudio()?.setSpeechDucking?.(true);

      el.onplay = () => {
        if (token !== speechToken || destroyed || voiceMuted) {
          releaseAudioElement(el);
          return;
        }
        speaking = true;
        activeClipKey = clipKey;
        activeLine = line;
        lastVoiceProvider = 'recorded';
        getActiveAudio()?.setSpeechDucking?.(true);
        notifyStart();
      };
      el.onended = () => {
        if (token !== speechToken || destroyed) return;
        finishSpeech(token);
        if (onEnded) onEnded();
      };
      el.onerror = () => handleAudioFailure({ name: 'MediaError' });

      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => notifyStart(), (err) => handleAudioFailure(err));
      }
      return true;
    } catch (err) {
      handleAudioFailure(err);
      return speaking;
    }
  }

  function setVoiceMuted(muted) {
    voiceMuted = Boolean(muted);
    saveBool(VOICE_MUTE_KEY, voiceMuted);
    if (voiceMuted) stopSpeaking();
  }

  function setVoiceVolume(volume) {
    voiceVolume = Math.max(0, Math.min(1, Number(volume) || 0));
    saveNumber(VOICE_VOL_KEY, voiceVolume);
    if (activeAudioEl) {
      activeAudioEl.volume = voiceVolume;
    }
  }

  function setAllowBrowserSpeech(allowed) {
    allowBrowserSpeech = Boolean(allowed);
    saveBool(BROWSER_TTS_KEY, allowBrowserSpeech);
    if (!allowBrowserSpeech && lastVoiceStatus === 'browser-fallback') {
      stopSpeaking();
      setVoiceStatus('text-only', '');
    }
  }

  async function requestDialogue(context, onUpdate, requestOptions = {}) {
    abortPendingRequest();
    const reqId = ++activeRequestId;
    const type = context.type || 'intro';
    const key = type === 'title'
      ? 'intro'
      : type === 'campaignVictory'
        ? 'victory'
        : resolveLevelKey(context.levelId, context.levelIndex);
    const progressTag = context.progressTag || '';
    const clipKey = progressTag ? `${type}:${key}:${progressTag}` : `${type}:${key}`;
    const cacheKey = clipKey;
    const force = Boolean(requestOptions?.force);
    const scriptOnly = Boolean(requestOptions?.scriptOnly);
    const fallbackMood = type === 'victory' || type === 'campaignVictory'
      ? 'celebrating'
      : type === 'hint'
        ? 'thinking'
        : type === 'encouragement'
          ? (progressTag === 'progressMelodyReset' || progressTag === 'progressMelodyResetC' || progressTag === 'progressBlocked'
              ? 'encouraging'
              : 'happy')
          : 'warm';

    if (!force && clipKey && clipKey === lastSkippedClipKey) {
      return {
        text: currentLine,
        source: currentSource,
        provider: currentProvider,
        isLiveAi: describeProvider(currentProvider).isLiveAi,
        type,
        clipKey,
        cacheKey,
        skipped: true,
      };
    }

    if (force || clipKey !== lastSkippedClipKey) {
      lastSkippedClipKey = '';
    }

    currentClipKey = clipKey;

    if (!scriptOnly && cache.has(cacheKey)) {
      const cached = { ...cache.get(cacheKey), isUpdate: false };
      currentLine = cached.text;
      currentSource = cached.source;
      currentProvider = cached.provider || 'script-fallback';
      if (typeof onUpdate === 'function' && reqId === activeRequestId && !destroyed) onUpdate(cached);
      return cached;
    }

    const fallbackText = getFallbackDialogue({
      levelId: context.levelId,
      levelIndex: context.levelIndex,
      type,
      progressTag,
    });
    const fallbackResult = {
      text: fallbackText,
      mood: fallbackMood,
      source: 'script',
      provider: 'script-fallback',
      isLiveAi: false,
      type,
      clipKey,
      cacheKey,
      isUpdate: false,
    };
    currentLine = fallbackText;
    currentSource = 'script';
    currentProvider = 'script-fallback';
    if (typeof onUpdate === 'function' && reqId === activeRequestId && !destroyed) onUpdate(fallbackResult);

    if (scriptOnly || !endpoint || !fetchImpl || destroyed) {
      cache.set(cacheKey, {
        text: fallbackText,
        mood: fallbackMood,
        source: 'script',
        provider: 'script-fallback',
        type,
        clipKey,
        cacheKey,
      });
      return fallbackResult;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeAbortController = controller;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const resp = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildDialoguePayload(context)),
        signal: controller?.signal,
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const replyText = sanitizeAiLine(data?.text || data?.dialogue || data?.message);
      if (!replyText) {
        cache.set(cacheKey, {
          text: fallbackText,
          mood: fallbackMood,
          source: 'script',
          provider: 'script-fallback',
          type,
          clipKey,
          cacheKey,
        });
        return fallbackResult;
      }

      const provider = typeof data?.provider === 'string' && data.provider
        ? data.provider
        : 'script-fallback';
      const meta = describeProvider(provider);
      const stored = {
        text: replyText,
        mood: typeof data?.mood === 'string' && data.mood ? data.mood : fallbackMood,
        source: meta.source,
        provider,
        isLiveAi: meta.isLiveAi,
        type,
        clipKey,
        cacheKey,
      };
      cache.set(cacheKey, stored);
      const replyResult = { ...stored, isUpdate: true };
      if (reqId === activeRequestId && !destroyed) {
        currentLine = replyText;
        currentSource = meta.source;
        currentProvider = provider;
        if (typeof onUpdate === 'function') onUpdate(replyResult);
      }
      return replyResult;
    } catch {
      if (reqId === activeRequestId && !destroyed) {
        cache.set(cacheKey, {
          text: fallbackText,
          mood: fallbackMood,
          source: 'script',
          provider: 'script-fallback',
          type,
          clipKey,
          cacheKey,
        });
      }
      return fallbackResult;
    } finally {
      if (timer) clearTimeout(timer);
      if (activeAbortController === controller) activeAbortController = null;
    }
  }

  return {
    getFallbackDialogue,
    requestDialogue,
    speak,
    playLaugh: () => speak('Ho ho ho!', 'greeting:ho-ho-ho', { force: true }),
    replay: () => speak(currentLine, currentClipKey, { force: true }),
    skip,
    stopSpeaking,
    wasSkipped: () => Boolean(lastSkippedClipKey && lastSkippedClipKey === currentClipKey),
    setVoiceMuted,
    isVoiceMuted: () => voiceMuted,
    toggleVoice() { setVoiceMuted(!voiceMuted); return voiceMuted; },
    setVoiceVolume,
    getVoiceVolume: () => voiceVolume,
    setAllowBrowserSpeech,
    isBrowserSpeechAllowed: () => allowBrowserSpeech,
    getVoiceStatus: () => lastVoiceStatus,
    getVoiceError: () => lastVoiceError,
    getVoiceProvider: () => lastVoiceProvider,
    isSpeaking: () => speaking,
    getCurrentLine: () => currentLine,
    getCurrentClipKey: () => currentClipKey,
    getCurrentSource: () => currentSource,
    getCurrentProvider: () => currentProvider,
    hasAiEndpoint: () => Boolean(endpoint),
    hasVoiceService: () => Boolean(voiceRequest),
    hasSpeechSupport: hasSpeech,
    hasPendingAutoSpeak: () => Boolean(pendingAutoSpeak),
    hasMatchingRecording: (clipKey, text) => {
      const expected = voiceTexts?.[clipKey];
      return Boolean(voiceManifest?.[clipKey] && expected !== undefined
        && normalizeVoiceText(expected) === normalizeVoiceText(text));
    },
    getCacheSize: () => cache.size,
    destroy() {
      destroyed = true;
      activeRequestId++;
      abortPendingRequest();
      detachUnlockListener();
      stopSpeaking();
      cache.clear();
      ttsBlobCache.clear();
    },
  };
}
