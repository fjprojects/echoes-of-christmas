/**
 * Echoes of Christmas — AI Santa Storyteller & Voice Module
 *
 * Gives Santa a warm, funny, slightly worried, encouraging voice across every
 * level of Mistlewick.
 *
 * Safety & Architecture:
 *   - NEVER stores or reads any AI API key in browser code.
 *   - Optional live AI calls only go to a server-side endpoint (`endpoint`),
 *     with strict timeouts, caching, and non-blocking fallback.
 *   - No backend endpoint is configured in this static repo yet, so verified
 *     prewritten dialogue is used reliably until a server endpoint is added.
 *   - Web Speech API voice uses the exact same text as the subtitle card,
 *     never overlaps multiple voices, and respects Voice On/Off preferences.
 */

import { getActiveAudio } from './audio.js';

const VOICE_MUTE_KEY = 'echoes-of-christmas-santa-voice-muted';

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

function loadVoiceMuted() {
  try {
    const sess = typeof window !== 'undefined' ? window.sessionStorage?.getItem(VOICE_MUTE_KEY) : null;
    if (sess === '1') return true;
    if (sess === '0') return false;
    const local = typeof window !== 'undefined' ? window.localStorage?.getItem(VOICE_MUTE_KEY) : null;
    return local === '1';
  } catch {
    return false;
  }
}

function saveVoiceMuted(muted) {
  const flag = muted ? '1' : '0';
  try {
    window.sessionStorage?.setItem(VOICE_MUTE_KEY, flag);
  } catch { /* ignore */ }
  try {
    window.localStorage?.setItem(VOICE_MUTE_KEY, flag);
  } catch { /* ignore */ }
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

const LEVEL_ORDER = ['first-echo', 'two-hands', 'lantern-grove', 'echo-choir'];

export function resolveLevelKey(levelId, levelIndex = 0) {
  if (levelId && SANTA_SCRIPTS[levelId]) return levelId;
  return LEVEL_ORDER[levelIndex] || 'first-echo';
}

/**
 * Resolve the configured server-side AI endpoint, if any.
 * Never checks or exposes any API key.
 */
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

/**
 * Get verified fallback dialogue for a level & moment without any network call.
 */
export function getFallbackDialogue({
  levelId = '',
  levelIndex = 0,
  type = 'intro',
  progressTag = '',
} = {}) {
  if (type === 'title') {
    return SANTA_SCRIPTS.title.intro;
  }
  if (type === 'campaignVictory') {
    return SANTA_SCRIPTS.victory.victory;
  }

  const key = resolveLevelKey(levelId, levelIndex);
  const script = SANTA_SCRIPTS[key];
  if (!script) {
    return SANTA_SCRIPTS['first-echo'].intro;
  }

  if (type === 'hint') return script.hint;
  if (type === 'victory') return script.victory;
  if (type === 'encouragement') {
    if (progressTag && script[progressTag]) return script[progressTag];
    return script.progressEcho || script.progressGate || script.hint;
  }
  return script.intro;
}

/**
 * Basic guardrail check so an AI response never replaces Santa's story with
 * empty, overly long, or broken output.
 */
function sanitizeAiLine(text) {
  if (typeof text !== 'string') return '';
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length < 12 || cleaned.length > 360) return '';
  return cleaned;
}

/**
 * Create the Santa storyteller controller with caching, safe optional server AI
 * calls, and non-overlapping Web Speech voice output.
 */
export function createSantaStoryteller(options = {}) {
  const endpoint = resolveAiEndpoint(options.aiEndpoint);
  const fetchImpl = options.fetch || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 2500;
  const cache = new Map();

  let voiceMuted = Boolean(options.voiceMuted ?? loadVoiceMuted());
  let currentLine = '';
  let currentSource = 'script'; // 'script' | 'ai'
  let activeRequestId = 0;
  let speaking = false;
  let destroyed = false;

  const hasSpeech = () =>
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance === 'function';

  function pickWarmVoice() {
    if (!hasSpeech()) return null;
    try {
      const voices = window.speechSynthesis.getVoices?.() || [];
      const en = voices.filter((v) => /^en/i.test(v.lang));
      const preferred = en.find((v) =>
        /daniel|george|arthur|oliver|david|mark|google uk english male|samantha/i.test(v.name)
      );
      return preferred || en[0] || voices[0] || null;
    } catch {
      return null;
    }
  }

  function stopSpeaking() {
    speaking = false;
    getActiveAudio()?.setSpeechDucking?.(false);
    if (!hasSpeech()) return;
    try {
      window.speechSynthesis.cancel();
    } catch { /* ignore */ }
  }

  function speak(text) {
    const line = String(text ?? currentLine ?? '').trim();
    if (!line || voiceMuted || destroyed || !hasSpeech()) return false;
    stopSpeaking();
    try {
      const utter = new window.SpeechSynthesisUtterance(line);
      const voice = pickWarmVoice();
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang || 'en-US';
      utter.rate = 0.93;
      utter.pitch = 0.88;
      utter.volume = 0.92;
      utter.onstart = () => {
        speaking = true;
        getActiveAudio()?.setSpeechDucking?.(true);
      };
      utter.onend = () => {
        speaking = false;
        getActiveAudio()?.setSpeechDucking?.(false);
        const cur = getSantaPose();
        if (cur === 'talking' || cur === 'pointing' || cur === 'thinking') {
          setSantaPose('idle', 0);
        }
      };
      utter.onerror = () => {
        speaking = false;
        getActiveAudio()?.setSpeechDucking?.(false);
        const cur = getSantaPose();
        if (cur === 'talking') setSantaPose('idle', 0);
      };
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      speaking = false;
      return false;
    }
  }

  function setVoiceMuted(muted) {
    voiceMuted = Boolean(muted);
    saveVoiceMuted(voiceMuted);
    if (voiceMuted) stopSpeaking();
  }

  /**
   * Build the safe, factual context sent to the server AI endpoint.
   * Contains only real level facts so the AI cannot invent puzzle rules.
   */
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

  /**
   * Request Santa dialogue immediately with guaranteed fallback text, then
   * optionally refine it once from the secure backend endpoint (cached).
   */
  async function requestDialogue(context, onUpdate) {
    const reqId = ++activeRequestId;
    const type = context.type || 'intro';
    const key = resolveLevelKey(context.levelId, context.levelIndex);
    const progressTag = context.progressTag || '';
    const cacheKey = `${type}:${key}:${progressTag}`;

    // Return cached line right away (never call AI repeatedly for the same moment).
    if (cache.has(cacheKey)) {
      const cached = cache.get(cacheKey);
      currentLine = cached.text;
      currentSource = cached.source;
      if (typeof onUpdate === 'function') onUpdate(cached);
      return cached;
    }

    // Immediate verified fallback so gameplay is never blocked.
    const fallbackText = getFallbackDialogue({
      levelId: context.levelId,
      levelIndex: context.levelIndex,
      type,
      progressTag,
    });
    const fallbackResult = { text: fallbackText, source: 'script', type, cacheKey };
    currentLine = fallbackText;
    currentSource = 'script';
    if (typeof onUpdate === 'function') onUpdate(fallbackResult);

    // If no secure server endpoint is configured, stop cleanly with fallback.
    if (!endpoint || !fetchImpl || destroyed) {
      cache.set(cacheKey, fallbackResult);
      return fallbackResult;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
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
        cache.set(cacheKey, fallbackResult);
        return fallbackResult;
      }

      const aiResult = { text: aiText, source: 'ai', type, cacheKey };
      cache.set(cacheKey, aiResult);
      if (reqId === activeRequestId && !destroyed) {
        currentLine = aiText;
        currentSource = 'ai';
        if (typeof onUpdate === 'function') onUpdate(aiResult);
      }
      return aiResult;
    } catch {
      cache.set(cacheKey, fallbackResult);
      return fallbackResult;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return {
    getFallbackDialogue,
    requestDialogue,
    speak,
    replay: () => speak(currentLine),
    stopSpeaking,
    setVoiceMuted,
    isVoiceMuted: () => voiceMuted,
    toggleVoice() {
      setVoiceMuted(!voiceMuted);
      return voiceMuted;
    },
    isSpeaking: () => speaking,
    getCurrentLine: () => currentLine,
    getCurrentSource: () => currentSource,
    hasAiEndpoint: () => Boolean(endpoint),
    hasSpeechSupport: hasSpeech,
    getCacheSize: () => cache.size,
    destroy() {
      destroyed = true;
      activeRequestId++;
      stopSpeaking();
      cache.clear();
    },
  };
}
