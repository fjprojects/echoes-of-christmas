/**
 * Echoes of Christmas — Santa Storyteller & Natural Voice Module
 *
 * Priority order for Santa's voice:
 *   1. Pre-recorded / pre-generated natural voice assets in
 *      `./audio/santa/<clipKey>.mp3` (configurable via `voiceBaseUrl` /
 *      `voiceManifest`). Currently includes the real uploaded `"Ho ho ho!"`
 *      Santa recording (`ho-ho-ho.mp3`) for greetings and celebrations.
 *      Zero API keys in browser code, zero network lag.
 *   2. Optional browser `speechSynthesis` fallback — OFF by default so the game
 *      never silently pretends a robotic OS voice is a natural recording.
 *   3. Always displays crisp readable subtitles using the exact same script.
 *
 * Safety:
 *   - No AI API keys ever exist in browser JavaScript.
 *   - Optional live AI dialogue requests go strictly through a server endpoint.
 */

import { getActiveAudio } from './audio.js';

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
      'Ho ho — oh dear! Mistlewick went dark tonight, and the great tree is cold. Only your glowing echoes can help me light it again. Ready to lend a hand?',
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
    progressGate:
      'Click! The brass gate swung right open. Hurry over to the glowing tree!',
    victory:
      'Wonderful! You brought your first little echo to life. But our tree is still waiting. Next up is Two Hands — we will need a second helper!',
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
    progressGate:
      'Both plates are glowing warm and bright! The way to the tree is open!',
    victory:
      'Well done, my friend! Two echoes working together like old elves. Now let us head into the grove — there is a warm lantern waiting there.',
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
    progressGate:
      'The grove gate is open! Go give that Christmas tree its sparkle back!',
    victory:
      'Oh, my heart is glowing warmer than my cocoa! You guided three echoes through the frosty grove. One last room awaits — listen closely, it is The Echo Choir!',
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
    progressGate:
      'Hark! All three bells sang together and opened the gate! Walk through to finish our Christmas song!',
    victory:
      'Ho ho ho! Did you hear that? You and your echoes sang Christmas right back to Mistlewick! Let us go see the Great Everlight shine!',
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
export const SANTA_VOICE_FILES = Object.freeze({
  'greeting:ho-ho-ho': 'ho-ho-ho.mp3',
  'title:intro': 'title-intro.mp3',
  'intro:first-echo': 'first-echo-intro.mp3',
  'hint:first-echo': 'first-echo-hint.mp3',
  'encouragement:first-echo:progressEcho': 'first-echo-progress-echo.mp3',
  'encouragement:first-echo:progressGate': 'first-echo-progress-gate.mp3',
  'victory:first-echo': 'first-echo-victory.mp3',
  'intro:two-hands': 'two-hands-intro.mp3',
  'hint:two-hands': 'two-hands-hint.mp3',
  'encouragement:two-hands:progressEcho': 'two-hands-progress-echo.mp3',
  'encouragement:two-hands:progressGate': 'two-hands-progress-gate.mp3',
  'victory:two-hands': 'two-hands-victory.mp3',
  'intro:lantern-grove': 'lantern-grove-intro.mp3',
  'hint:lantern-grove': 'lantern-grove-hint.mp3',
  'encouragement:lantern-grove:progressEcho': 'lantern-grove-progress-echo.mp3',
  'encouragement:lantern-grove:progressLantern': 'lantern-grove-progress-lantern.mp3',
  'encouragement:lantern-grove:progressGate': 'lantern-grove-progress-gate.mp3',
  'victory:lantern-grove': 'lantern-grove-victory.mp3',
  'intro:echo-choir': 'echo-choir-intro.mp3',
  'hint:echo-choir': 'echo-choir-hint.mp3',
  'encouragement:echo-choir:progressEcho': 'echo-choir-progress-echo.mp3',
  'encouragement:echo-choir:progressMelody1': 'echo-choir-note-c.mp3',
  'encouragement:echo-choir:progressMelody2': 'echo-choir-note-g.mp3',
  'encouragement:echo-choir:progressMelodyReset': 'echo-choir-melody-reset.mp3',
  'encouragement:echo-choir:progressGate': 'echo-choir-gate.mp3',
  'victory:echo-choir': 'echo-choir-victory.mp3',
  'campaignVictory:victory': 'campaign-victory.mp3',
});

const LEVEL_ORDER = ['first-echo', 'two-hands', 'lantern-grove', 'echo-choir'];

export function resolveLevelKey(levelId, levelIndex = 0) {
  if (levelId && SANTA_SCRIPTS[levelId]) return levelId;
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
  return '';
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
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 2500;
  const voiceBaseUrl = options.voiceBaseUrl || './audio/santa/';
  const voiceManifest = options.voiceManifest || SANTA_VOICE_FILES;
  const cache = new Map();
  const missingClipKeys = new Set();

  let voiceMuted = Boolean(options.voiceMuted ?? loadBool(VOICE_MUTE_KEY, false));
  let voiceVolume = options.voiceVolume ?? loadNumber(VOICE_VOL_KEY, 0.92);
  // IMPORTANT: Browser speechSynthesis is OFF by default so we never silently
  // play a robotic OS voice pretending it's a natural Santa recording.
  let allowBrowserSpeech = Boolean(options.allowBrowserSpeech ?? loadBool(BROWSER_TTS_KEY, false));

  let currentLine = '';
  let currentClipKey = 'title:intro';
  let currentSource = 'script';
  let lastVoiceStatus = 'text-only'; // 'recorded' | 'browser-fallback' | 'text-only'
  let activeRequestId = 0;
  let speechToken = 0;
  let activeAudioEl = null;
  let activeAbortController = null;
  let activeClipKey = '';
  let activeLine = '';
  let lastSkippedClipKey = '';
  let pendingAutoSpeak = null; // { line, clipKey } queued when browser blocks autoplay
  let unlockListenerAttached = false;
  let speaking = false;
  let destroyed = false;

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
      if (target.closest('[data-action="santa-skip"]')) {
        pendingAutoSpeak = null;
        return;
      }
      if (target.closest('[data-action="santa-voice"]')) {
        return;
      }
    }
    const pending = pendingAutoSpeak;
    pendingAutoSpeak = null;
    if (!pending || destroyed || voiceMuted) return;
    if (pending.clipKey && pending.clipKey === lastSkippedClipKey) return;
    speak(pending.line, pending.clipKey, { force: true });
  }

  function queueAutoSpeakOnGesture(line, clipKey) {
    if (destroyed || voiceMuted || typeof window === 'undefined') return;
    pendingAutoSpeak = { line, clipKey };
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
  }

  function abortPendingRequest() {
    if (activeAbortController) {
      try { activeAbortController.abort(); } catch { /* ignore */ }
      activeAbortController = null;
    }
  }

  /** Drop an in-flight dialogue request without marking the next line skipped. */
  function cancelPending() {
    activeRequestId += 1;
    abortPendingRequest();
  }

  function skip() {
    activeRequestId += 1;
    abortPendingRequest();
    lastSkippedClipKey = currentClipKey || activeClipKey || '';
    stopSpeaking();
  }

  function finishSpeech(token) {
    if (token !== undefined && token !== speechToken) return;
    speaking = false;
    activeClipKey = '';
    activeLine = '';
    activeAudioEl = null;
    getActiveAudio()?.setSpeechDucking?.(false);
    restorePoseIfSpeaking();
  }

  function speakWithBrowserFallback(line, clipKey, token) {
    if (token !== speechToken || destroyed || voiceMuted) return false;
    if (!allowBrowserSpeech || !hasSpeech()) {
      lastVoiceStatus = 'text-only';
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
      utter.onstart = () => {
        if (token !== speechToken || destroyed || voiceMuted) return;
        speaking = true;
        activeClipKey = clipKey;
        activeLine = line;
        lastVoiceStatus = 'browser-fallback';
        getActiveAudio()?.setSpeechDucking?.(true);
      };
      utter.onend = () => finishSpeech(token);
      utter.onerror = () => finishSpeech(token);
      speaking = true;
      activeClipKey = clipKey;
      activeLine = line;
      lastVoiceStatus = 'browser-fallback';
      getActiveAudio()?.setSpeechDucking?.(true);
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      finishSpeech(token);
      lastVoiceStatus = 'text-only';
      return false;
    }
  }

  /**
   * Speak Santa's line using pre-recorded natural voice assets first.
   * Falls back to optional browser speech ONLY if the player opted in.
   * Guarantees at most one voice plays at a time and stale callbacks are ignored.
   */
  function speak(text, clipKeyOverride, speakOptions = {}) {
    const line = String(text ?? currentLine ?? '').trim();
    const clipKey = clipKeyOverride || currentClipKey;
    const force = Boolean(speakOptions?.force);
    if (!line || voiceMuted || destroyed) return false;
    if (!force && clipKey && clipKey === lastSkippedClipKey) return false;
    if (!force && speaking && activeClipKey === clipKey && activeLine === line) {
      return true;
    }

    if (force) {
      lastSkippedClipKey = '';
    }

    stopSpeaking();
    const token = speechToken;

    const fileName = voiceManifest?.[clipKey];
    if (fileName && hasHtmlAudio() && !missingClipKeys.has(clipKey)) {
      let fallbackAttempted = false;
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
          getActiveAudio()?.setSpeechDucking?.(false);
          queueAutoSpeakOnGesture(line, clipKey);
          return;
        }

        missingClipKeys.add(clipKey);
        if (!speakWithBrowserFallback(line, clipKey, token)) {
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
        lastVoiceStatus = 'recorded';
        getActiveAudio()?.setSpeechDucking?.(true);

        el.onplay = () => {
          if (token !== speechToken || destroyed || voiceMuted) {
            releaseAudioElement(el);
            return;
          }
          speaking = true;
          activeClipKey = clipKey;
          activeLine = line;
          lastVoiceStatus = 'recorded';
          getActiveAudio()?.setSpeechDucking?.(true);
        };
        el.onended = () => {
          if (token !== speechToken || destroyed) return;
          finishSpeech(token);
        };
        el.onerror = () => handleAudioFailure({ name: 'MediaError' });

        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch((err) => handleAudioFailure(err));
        }
        return true;
      } catch (err) {
        handleAudioFailure(err);
        return speaking;
      }
    }

    return speakWithBrowserFallback(line, clipKey, token);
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
      lastVoiceStatus = 'text-only';
    }
  }

  function buildPayload(context) {
    const key = resolveLevelKey(context.levelId, context.levelIndex);
    const script = SANTA_SCRIPTS[key];
    return {
      levelId: key,
      levelName: context.levelName || script?.name || `Level ${(context.levelIndex ?? 0) + 1}`,
      objective: context.objective || script?.objective || '',
      story: script?.intro || '',
      mechanics: script?.mechanics || [],
      melody: Array.isArray(context.melody) && context.melody.length > 0
        ? context.melody
        : (script?.melody || []),
      progress: {
        turn: context.turn ?? 0,
        echoCount: context.echoCount ?? 0,
        melodyProgress: context.melodyProgress ?? 0,
        progressTag: context.progressTag || '',
      },
      type: context.type || 'intro',
      rules:
        'Use short, simple everyday English. Be warm, friendly, slightly funny, and encouraging like Santa. Do not invent puzzle rules or mention technical terms.',
    };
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

    if (!force && clipKey && clipKey === lastSkippedClipKey) {
      return { text: currentLine, source: currentSource, type, clipKey, cacheKey, skipped: true };
    }

    if (force || clipKey !== lastSkippedClipKey) {
      lastSkippedClipKey = '';
    }

    currentClipKey = clipKey;

    if (cache.has(cacheKey)) {
      const cached = { ...cache.get(cacheKey), isUpdate: false };
      currentLine = cached.text;
      currentSource = cached.source;
      if (typeof onUpdate === 'function' && reqId === activeRequestId && !destroyed) onUpdate(cached);
      return cached;
    }

    const fallbackText = getFallbackDialogue({
      levelId: context.levelId,
      levelIndex: context.levelIndex,
      type,
      progressTag,
    });
    const fallbackResult = { text: fallbackText, source: 'script', type, clipKey, cacheKey, isUpdate: false };
    currentLine = fallbackText;
    currentSource = 'script';
    if (typeof onUpdate === 'function' && reqId === activeRequestId && !destroyed) onUpdate(fallbackResult);

    if (!endpoint || !fetchImpl || destroyed) {
      cache.set(cacheKey, { text: fallbackText, source: 'script', type, clipKey, cacheKey });
      return fallbackResult;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeAbortController = controller;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const resp = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(context)),
        signal: controller?.signal,
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const aiText = sanitizeAiLine(data?.text || data?.dialogue || data?.message);
      if (!aiText) {
        cache.set(cacheKey, { text: fallbackText, source: 'script', type, clipKey, cacheKey });
        return fallbackResult;
      }

      const aiStored = { text: aiText, source: 'ai', type, clipKey, cacheKey };
      cache.set(cacheKey, aiStored);
      const aiResult = { ...aiStored, isUpdate: true };
      if (reqId === activeRequestId && !destroyed) {
        currentLine = aiText;
        currentSource = 'ai';
        if (typeof onUpdate === 'function') onUpdate(aiResult);
      }
      return aiResult;
    } catch {
      if (reqId === activeRequestId && !destroyed) {
        cache.set(cacheKey, { text: fallbackText, source: 'script', type, clipKey, cacheKey });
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
    cancelPending,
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
    isSpeaking: () => speaking,
    getCurrentLine: () => currentLine,
    getCurrentClipKey: () => currentClipKey,
    getCurrentSource: () => currentSource,
    hasAiEndpoint: () => Boolean(endpoint),
    hasSpeechSupport: hasSpeech,
    getCacheSize: () => cache.size,
    destroy() {
      destroyed = true;
      activeRequestId++;
      abortPendingRequest();
      detachUnlockListener();
      stopSpeaking();
      cache.clear();
    },
  };
}
