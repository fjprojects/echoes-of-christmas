/**
 * Echoes of Christmas — UI & Interactive Tutorial Layer
 *
 * Pure Vanilla JS DOM presentation layer with zero broken static dependencies.
 * Supports optional injection of:
 *   - `@formkit/auto-animate` via `options.autoAnimate` (or globalThis.__ECHOES_AUTO_ANIMATE__)
 *   - `driver.js` via `options.driver` (or globalThis.driver?.js?.driver)
 * Includes built-in animation & spotlight tutorial fallbacks when absent.
 */

import { getActiveAudio } from './audio.js';
import { createBackendClient } from './api.js';
import {
  createSantaStoryteller,
  describeProvider,
  getSantaPose,
  setSantaPose,
} from './santa.js';
import {
  BUILD_ID,
  PROTOTYPE_ID,
  formatPrototypeLabel,
  formatRunReport,
  normalizeBuildId,
  shouldShowPrototypeLabel,
} from './buildInfo.js';

const TUTORIAL_STORAGE_KEY = 'echoes-of-christmas-tutorial-seen';
const PROGRESS_STORAGE_KEY = 'echoes-of-christmas-progress';
const VISITED_STORAGE_KEY = 'echoes-of-christmas-visited';
const REDUCED_MOTION_KEY = 'echoes-of-christmas-reduced-motion';

function loadHasVisited() {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(VISITED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveHasVisited() {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(VISITED_STORAGE_KEY, '1');
    }
  } catch { /* ignore */ }
}

const LEGACY_FOUR_LEVEL_IDS = ['first-echo', 'two-hands', 'lantern-grove', 'echo-choir'];

/**
 * Decides which opening Santa line the current screen transition needs.
 * Title dialogue fires once per dashboard entry; level intros fire once per
 * level entry and never repeat on a plain UI rerender.
 */
export function getSantaOpeningCue({
  screen,
  prevScreen,
  levelIndex,
  spokenTitle = false,
  lastIntroLevel = -1,
} = {}) {
  if (screen === 'title') return spokenTitle ? null : 'title';
  if (screen === 'playing') {
    const resumedFromPause = prevScreen === 'paused' && lastIntroLevel === levelIndex;
    if (!resumedFromPause && (prevScreen !== 'playing' || lastIntroLevel !== levelIndex)) {
      return 'intro';
    }
  }
  return null;
}

export function computeUnlockedLevelIds(levels = [], completedIds = [], extraUnlockedIds = []) {
  const completed = new Set(completedIds.filter((id) => typeof id === 'string'));
  const unlocked = new Set(extraUnlockedIds.filter((id) => typeof id === 'string'));

  for (let i = 0; i < levels.length; i += 1) {
    const lvl = levels[i];
    if (!lvl?.id) continue;
    if (i === 0 || completed.has(lvl.id)) {
      unlocked.add(lvl.id);
      continue;
    }
    const req = lvl.unlockAfter;
    if (!req) {
      const prev = levels[i - 1];
      if (!prev || completed.has(prev.id)) unlocked.add(lvl.id);
    } else if (completed.has(req)) {
      unlocked.add(lvl.id);
    }
  }
  return [...unlocked];
}

/**
 * Returns true when every level in the campaign is marked complete.
 */
export function isCampaignComplete(levels = [], savedProgress = null) {
  if (!Array.isArray(levels) || levels.length === 0 || !savedProgress) return false;
  const completed = new Set(Array.isArray(savedProgress.completedLevels) ? savedProgress.completedLevels : []);
  return levels.every((lvl) => lvl?.id && completed.has(lvl.id));
}

/**
 * Resolve the level the Dashboard Continue button should resume.
 *
 * The saved `levelIndex` is restored when it still points at an incomplete
 * level (e.g. the player selected an unlocked room and exited). If the saved
 * level is already complete (for example after refreshing from the
 * level-complete screen without advancing), Continue moves on to the next
 * unlocked incomplete level instead of replaying a finished room.
 * When every level is complete there is nothing to resume, so -1 is returned
 * and the dashboard shows the campaign-completed state instead of Continue.
 */
export function resolveContinueLevelIndex(levels = [], savedProgress = null) {
  if (!Array.isArray(levels) || levels.length === 0 || !savedProgress) return 0;
  if (isCampaignComplete(levels, savedProgress)) return -1;
  const savedIndex = Number.isInteger(savedProgress.levelIndex) ? savedProgress.levelIndex : 0;
  const target = savedIndex >= 0 && savedIndex < levels.length ? savedIndex : 0;
  const completed = new Set(Array.isArray(savedProgress.completedLevels) ? savedProgress.completedLevels : []);
  const savedId = levels[target]?.id;
  if (savedId && completed.has(savedId)) {
    const unlocked = new Set(
      computeUnlockedLevelIds(
        levels,
        [...completed],
        Array.isArray(savedProgress.unlockedLevelIds) ? savedProgress.unlockedLevelIds : [],
      ),
    );
    for (let i = target + 1; i < levels.length; i += 1) {
      const id = levels[i]?.id;
      if (id && unlocked.has(id) && !completed.has(id)) return i;
    }
    return target;
  }
  return target;
}

export const PYRAMID_ROW_COUNTS = Object.freeze([1, 3, 5, 7, 9]);

/**
 * Deterministic 3-star performance rating from actual turns and level parTurns.
 * - <= ceil(parTurns)        -> 3 stars
 * - <= ceil(parTurns * 1.5)  -> 2 stars
 * - > 150% of parTurns       -> 1 star
 * - Incomplete / invalid     -> 0 stars
 */
export function calculateStars(turns, parTurns) {
  const t = Number(turns);
  const par = Number(parTurns);
  if (!Number.isFinite(t) || t <= 0 || !Number.isFinite(par) || par <= 0) return 0;
  if (t <= Math.ceil(par)) return 3;
  if (t <= Math.ceil(par * 1.5)) return 2;
  return 1;
}

export function buildPyramidRows(levels = []) {
  const rows = [];
  let cursor = 0;
  for (const count of PYRAMID_ROW_COUNTS) {
    const slice = [];
    for (let i = 0; i < count && cursor < levels.length; i += 1, cursor += 1) {
      slice.push({ lvl: levels[cursor], idx: cursor });
    }
    if (slice.length > 0) rows.push(slice);
  }
  while (cursor < levels.length) {
    const extra = [];
    for (let i = 0; i < 9 && cursor < levels.length; i += 1, cursor += 1) {
      extra.push({ lvl: levels[cursor], idx: cursor });
    }
    rows.push(extra);
  }
  return rows;
}

export function getCampaignSummary(levels = [], savedProgress = null, chapters = []) {
  const completedSet = new Set(Array.isArray(savedProgress?.completedLevels) ? savedProgress.completedLevels : []);
  const bestStars = savedProgress?.bestStars && typeof savedProgress.bestStars === 'object'
    ? savedProgress.bestStars
    : {};
  const bestTurns = savedProgress?.bestTurns && typeof savedProgress.bestTurns === 'object'
    ? savedProgress.bestTurns
    : {};

  let completedCount = 0;
  let totalStars = 0;
  const maxStars = levels.length * 3;

  for (let i = 0; i < levels.length; i += 1) {
    const lvl = levels[i];
    if (!lvl?.id) continue;
    const isDone = completedSet.has(lvl.id) || completedSet.has(i);
    if (isDone) completedCount += 1;
    const recorded = Number(bestStars[lvl.id]);
    const computed = isDone && Number.isFinite(bestTurns[lvl.id])
      ? calculateStars(bestTurns[lvl.id], lvl.parTurns)
      : 0;
    const stars = isDone ? Math.max(1, Number.isFinite(recorded) ? recorded : 0, computed) : 0;
    totalStars += Math.min(3, stars);
  }

  let highestAchievement = 'Journey Begun';
  if (completedCount === 0) {
    highestAchievement = 'Not Started';
  } else if (completedCount === levels.length && totalStars === maxStars && maxStars > 0) {
    highestAchievement = `Perfect ${totalStars}/${maxStars} Stars`;
  } else if (completedCount === levels.length && levels.length > 0) {
    highestAchievement = 'Great Everlight Restored';
  } else {
    const completedChapters = (chapters || []).filter((ch) =>
      Array.isArray(ch.levelIds) && ch.levelIds.length > 0 && ch.levelIds.every((id) => completedSet.has(id)),
    );
    if (completedChapters.length > 0) {
      const top = completedChapters[completedChapters.length - 1];
      highestAchievement = top.reward || `Chapter ${top.number} Complete`;
    } else {
      highestAchievement = `${completedCount} ${completedCount === 1 ? 'Level' : 'Levels'} Lit`;
    }
  }

  return {
    completedCount,
    totalLevels: levels.length,
    totalStars,
    maxStars,
    highestAchievement,
  };
}

export function migrateSavedProgress(parsed, levels = []) {
  if (!parsed || typeof parsed !== 'object') return null;

  const isLegacy = parsed.version !== 2;
  const byId = new Map(levels.map((lvl, idx) => [lvl.id, idx]));

  const rawCompleted = Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [];
  const completedSet = new Set();
  for (const entry of rawCompleted) {
    if (typeof entry === 'string' && (byId.has(entry) || levels.length === 0)) {
      completedSet.add(entry);
    } else if (Number.isInteger(entry) && entry >= 0) {
      if (isLegacy && LEGACY_FOUR_LEVEL_IDS[entry]) {
        completedSet.add(LEGACY_FOUR_LEVEL_IDS[entry]);
      } else if (levels[entry]?.id) {
        completedSet.add(levels[entry].id);
      }
    }
  }

  let resolvedIndex = 0;
  let resolvedId = typeof parsed.levelId === 'string' ? parsed.levelId : '';
  if (resolvedId && byId.has(resolvedId)) {
    resolvedIndex = byId.get(resolvedId);
  } else if (Number.isInteger(parsed.levelIndex) && parsed.levelIndex >= 0) {
    if (isLegacy && LEGACY_FOUR_LEVEL_IDS[parsed.levelIndex] && byId.has(LEGACY_FOUR_LEVEL_IDS[parsed.levelIndex])) {
      resolvedId = LEGACY_FOUR_LEVEL_IDS[parsed.levelIndex];
      resolvedIndex = byId.get(resolvedId);
    } else if (levels.length > 0) {
      resolvedIndex = Math.min(levels.length - 1, parsed.levelIndex);
      resolvedId = levels[resolvedIndex]?.id || '';
    } else {
      resolvedIndex = parsed.levelIndex;
    }
  } else if (levels[0]?.id) {
    resolvedId = levels[0].id;
  }

  const bestTurns = {};
  if (parsed.bestTurns && typeof parsed.bestTurns === 'object') {
    for (const [key, val] of Object.entries(parsed.bestTurns)) {
      const n = Number(val);
      if (Number.isFinite(n) && n > 0) bestTurns[key] = Math.round(n);
    }
  }

  const bestStars = {};
  if (parsed.bestStars && typeof parsed.bestStars === 'object') {
    for (const [key, val] of Object.entries(parsed.bestStars)) {
      const s = Number(val);
      if (Number.isFinite(s) && s >= 1 && s <= 3) bestStars[key] = Math.round(s);
    }
  }
  // Backfill bestStars from bestTurns for upgraded saves without losing higher stars.
  for (const id of completedSet) {
    const lvl = levels.find((item) => item.id === id);
    const computed = Number.isFinite(bestTurns[id]) && lvl?.parTurns
      ? calculateStars(bestTurns[id], lvl.parTurns)
      : 0;
    if (computed > (bestStars[id] ?? 0)) {
      bestStars[id] = computed;
    }
  }

  const completedLevels = [...completedSet];
  const hasProgress = Boolean(
    parsed.hasProgress
    || completedLevels.length > 0
    || resolvedIndex > 0
    || (parsed.turn ?? 0) > 0
    || (parsed.echoCount ?? 0) > 0,
  );
  if (!hasProgress) return null;

  const extraUnlocked = Array.isArray(parsed.unlockedLevelIds) ? parsed.unlockedLevelIds.slice() : [];
  if (resolvedId) extraUnlocked.push(resolvedId);
  // Legacy players who completed an old opener keep all original 4 openers reachable.
  if (isLegacy && completedLevels.some((id) => LEGACY_FOUR_LEVEL_IDS.includes(id))) {
    for (const legacyId of LEGACY_FOUR_LEVEL_IDS) {
      if (byId.has(legacyId)) extraUnlocked.push(legacyId);
    }
  }

  const unlockedLevelIds = levels.length > 0
    ? computeUnlockedLevelIds(levels, completedLevels, extraUnlocked)
    : [...new Set(extraUnlocked)];

  return {
    version: 2,
    levelId: resolvedId,
    levelIndex: resolvedIndex,
    completedLevels,
    unlockedLevelIds,
    bestTurns,
    bestStars,
    turn: Number(parsed.turn ?? 0),
    echoCount: Number(parsed.echoCount ?? 0),
    levelName: (levels[resolvedIndex]?.name || (typeof parsed.levelName === 'string' ? parsed.levelName : '')),
  };
}

function loadSavedProgress(levels = []) {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem(PROGRESS_STORAGE_KEY) : null;
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return migrateSavedProgress(parsed, levels);
  } catch {
    return null;
  }
}

function saveProgressData(data) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ ...data, hasProgress: true }));
    }
  } catch { /* ignore */ }
}

function clearSavedProgress() {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.removeItem(PROGRESS_STORAGE_KEY);
    }
  } catch { /* ignore */ }
}

function loadReducedMotionPref() {
  try {
    if (typeof window === 'undefined') return false;
    const raw = window.localStorage?.getItem(REDUCED_MOTION_KEY);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

function applyReducedMotionPref(value) {
  const enabled = Boolean(value);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(REDUCED_MOTION_KEY, enabled ? '1' : '0');
      window.dispatchEvent(new CustomEvent('eoc:reduced-motion', { detail: { reducedMotion: enabled } }));
    }
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.reducedMotion = enabled ? 'true' : 'false';
    }
  } catch { /* ignore */ }
}

const ICONS = {
  star: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a2 2 0 0 0-2 2v.4C6.6 5.2 4.5 8.2 4.5 12v4.3L3 18v1h18v-1l-1.5-1.7V12c0-3.8-2.1-6.8-5.5-7.6V4a2 2 0 0 0-2-2zm0 20a2.5 2.5 0 0 0 2.4-2H9.6a2.5 2.5 0 0 0 2.4 2z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.5" height="14" rx="1.4" fill="currentColor"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.4" fill="currentColor"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16.5 9.5l5 5M21.5 9.5l-5 5"/></svg>`,
  help: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9.6 9.3a2.6 2.6 0 1 1 3.7 2.4c-.9.4-1.3 1-1.3 2"/><circle cx="12" cy="17.2" r="1" fill="currentColor"/></svg>`,
  move: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3l3 4H9l3-4zm0 18l-3-4h6l-3 4zM3 12l4-3v6l-4-3zm18 0l-4 3V9l4 3z"/></svg>`,
  wait: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M12 7.5V12l3.2 2"/></svg>`,
  plate: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="4" fill="currentColor" opacity="0.75"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/></svg>`,
  santa: `<svg viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="19" fill="#132645" stroke="#f6c963" stroke-width="1.6"/>
    <path d="M9 19c1.2-7.5 6.4-11 11.4-11 5.4 0 9.6 3.5 11.6 10l-4 1.5c-2-2-5.5-2.8-8-2.8s-6.4.9-9 2.3z" fill="#c73545"/>
    <circle cx="31.5" cy="17.5" r="3" fill="#f7f5ee"/>
    <rect x="9.5" y="17.5" width="21" height="4.2" rx="2.1" fill="#f7f5ee"/>
    <circle cx="20" cy="24.5" r="6.8" fill="#f6ccb5"/>
    <circle cx="17.6" cy="23.2" r="1" fill="#231a24"/>
    <circle cx="22.4" cy="23.2" r="1" fill="#231a24"/>
    <circle cx="20" cy="25.2" r="1.35" fill="#e58886"/>
    <path d="M12.2 26.2c1.2 6.8 4.4 9.8 7.8 9.8s6.6-3 7.8-9.8c-1.8 1.5-4.4 2.1-7.8 2.1s-6-.6-7.8-2.1z" fill="#f7f5ee"/>
  </svg>`,
  treeMini: (tier = 0) => {
    const t1 = tier >= 1 ? '#ffd875' : 'rgba(180,206,240,0.22)';
    const t2 = tier >= 2 ? '#ffd875' : 'rgba(180,206,240,0.22)';
    const t3 = tier >= 3 ? '#ffd875' : 'rgba(180,206,240,0.22)';
    const st = tier >= 3 ? '#fff7cf' : 'rgba(180,206,240,0.28)';
    return `<svg viewBox="0 0 24 28" aria-hidden="true">
      <polygon points="12,1 13.4,3.8 16.4,4.2 14,6 14.8,9 12,7.3 9.2,9 10,6 7.6,4.2 10.6,3.8" fill="${st}"/>
      <polygon points="12,6 17,13 7,13" fill="${t3}"/>
      <polygon points="12,11 19,19 5,19" fill="${t2}"/>
      <polygon points="12,16 21,25 3,25" fill="${t1}"/>
      <rect x="10.2" y="24.5" width="3.6" height="3" rx="0.8" fill="#6b4a35"/>
    </svg>`;
  },
};

const ECHO_COLORS = ['#6ce6ff', '#82c8ff', '#6ff2d6', '#b99cff', '#fface1'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isDuplicateLevelLabel(text, levelNumber) {
  const cleaned = String(text ?? '').trim();
  if (!cleaned) return true;
  if (/^level\s*\d+$/i.test(cleaned)) return true;
  return cleaned.toLowerCase() === `level ${levelNumber}`.toLowerCase();
}

function loadTutorialSeen() {
  try {
    return window.localStorage?.getItem(TUTORIAL_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveTutorialSeen() {
  try {
    window.localStorage?.setItem(TUTORIAL_STORAGE_KEY, '1');
  } catch {
    // Ignore storage issues.
  }
}

/**
 * Per-level story onboarding. Every level must clearly answer:
 * Why am I here? What is my goal? How does this room work? What is my first step?
 * The four chapter-opening levels get tailored wording; every other room in the
 * campaign falls back to facts from the level metadata below.
 */
export const LEVEL_BRIEFS = Object.freeze({
  'first-echo': {
    why: "Mistlewick's Great Everlight went dark tonight, and this first locked gate is blocking the path to the village tree. Only a glowing echo can hold it open.",
    goal: 'Stand on plate A with an echo holding it, walk through gate 1, and reach the Christmas tree.',
    how: 'A pressure plate keeps its gate open only while someone stands on it. Press R to rewind: your last walk becomes a glowing echo that repeats every step you took.',
    first: 'Press Right (or D) twice to stand on plate A, then press R to rewind and leave your echo there.',
  },
  'two-hands': {
    why: 'The path deeper into Mistlewick needs two helpers at once, so this room teaches you to build a little team of echoes.',
    goal: 'Hold plate A and plate B at the same time to open gate 2, then walk through to the tree.',
    how: 'Each echo repeats one earlier walk. Leave your first echo on plate A, then use the next try to reach plate B and press R again so both plates are held together.',
    first: 'Walk right onto plate A and press R to leave your first echo holding it.',
  },
  'lantern-grove': {
    why: 'A frosty grove hides an old brass lantern that warms the way to the next piece of Mistlewick’s light, but its last gate needs teamwork.',
    goal: 'Light lantern K and keep plate C held to open gate 3, then reach the tree in the grove.',
    how: 'A lantern stays lit for the rest of the attempt once you touch it. Echoes can hold plates A and B while you pass through; then leave an echo on plate C while you touch lantern K.',
    first: 'Walk up to plate A and press R so your first echo can hold gate 1 open.',
  },
  'echo-choir': {
    why: 'The final gate to the Great Everlight only opens for the Echo Choir: the bells must sing C, then G, then E in exactly that order.',
    goal: 'Play the bells in order — C, then G, then E — then walk through the open gate to the tree.',
    how: 'You cannot reach C first on your own because G and E sit between you and C. Walk past them to C, press R to leave an echo, and wait: your echo rings C first while you step on G and then E. An echo repeats your walk, so it rings the bells you passed on the way.',
    first: 'Walk right all the way onto the C bell (past G and E), then press R. Wait for your echo to ring C, then step on G, then E.',
  },
});

export function getLevelBrief(levelId, context = {}) {
  const custom = LEVEL_BRIEFS[levelId];
  const melody = Array.isArray(context.melody)
    ? context.melody.map((n) => String(n).toUpperCase())
    : [];
  const title = context.levelName || context.title || 'this room';
  if (custom) {
    return {
      ...custom,
      goal: melody.length > 0 && levelId === 'echo-choir'
        ? `Play the bells in order: ${melody.join(' → ')}. Then walk through the open gate to the tree.`
        : custom.goal,
      how: melody.length > 0 && levelId === 'echo-choir'
        ? `You cannot reach ${melody[0]} first on your own because the other bells sit between you and it. Walk past them to ${melody[0]}, press R to leave an echo, and wait: your echo rings ${melody[0]} first while you step on ${melody.slice(1).join(' and ')}. An echo repeats your walk, so it rings the bells you passed on the way.`
        : custom.how,
      first: melody.length > 0 && levelId === 'echo-choir'
        ? `Walk right all the way onto the ${melody[0]} bell (past ${melody.slice(1).join(' and ')}), then press R. Wait for your echo to ring ${melody[0]}, then step on ${melody.slice(1).join(', then ')}.`
        : custom.first,
    };
  }

  const objective = context.objective || '';
  const santaIntro = context.santaIntro || '';
  const challenge = context.challenge || '';
  const hint = context.hint || '';

  if (melody.length > 0) {
    return {
      why: santaIntro || `The Great Everlight is still dark, and ${title} guards the next part of Mistlewick’s light.`,
      goal: objective || `Ring the bells in order: ${melody.join(' → ')}.`,
      how: `The bells must ring in order: ${melody.join(' → ')}. You cannot reach them all in order alone, so press R to leave an echo that repeats your walk and rings the early notes while you ring the later ones.`,
      first: hint || `Walk past the later bells to reach the ${melody[0]} bell, press R, then let your echo ring ${melody[0]} while you step on ${melody.slice(1).join(', then ')}.`,
    };
  }

  return {
    why: santaIntro || `The Great Everlight is still dark, and clearing ${title} brings another piece of Mistlewick’s warmth back.`,
    goal: objective || 'Open the gate and reach the Christmas tree.',
    how: challenge
      ? `${challenge}. Plates open gates only while someone stands on them; press R to leave an echo repeating your walk, and Space waits one turn.`
      : 'Plates open gates only while someone stands on them. Press R to rewind and leave a glowing echo that repeats your walk. Lanterns stay lit for the whole try, and Space waits one turn.',
    first: hint || santaIntro || 'Read the glowing lock, then take one step and watch what it needs.',
  };
}

export function buildTutorialSteps(levelId, state = {}, briefOverride = null) {
  const brief = briefOverride || getLevelBrief(levelId, state);
  const melody = Array.isArray(state.melody)
    ? state.melody.map((n) => String(n).toUpperCase())
    : [];
  const title = state.levelName ? `${state.levelName}: ` : '';
  const steps = [
    {
      element: '[data-role="objective"]',
      popover: {
        title: '1. Your Goal',
        description: `${title}${brief.why} Your goal: ${brief.goal} First step: ${brief.first}`,
      },
    },
    {
      element: '[data-tut="move"]',
      popover: {
        title: '2. Move',
        description: 'Use the arrow keys or WASD to walk one square at a time.',
      },
    },
    {
      element: '[data-tut="wait"]',
      popover: {
        title: '3. Wait',
        description: 'Press Space to stay still for one turn while your echoes move.',
      },
    },
    {
      element: '[data-tut="rewind"]',
      popover: {
        title: '4. Rewind to Leave an Echo',
        description: 'Press R or click Rewind to go back to the start. Your last walk stays behind as a glowing echo that repeats every step you took.',
      },
    },
  ];

  if (melody.length > 0) {
    steps.push({
      element: '[data-role="melody-bar"]',
      popover: {
        title: `5. Ring the Bells: ${melody.join(' → ')}`,
        description: `This room needs the bells played in order: ${melody.join(', then ')}. You cannot reach ${melody[0]} first alone, so walk past the others to ${melody[0]}, press R, wait for your echo to ring ${melody[0]}, then ring ${melody.slice(1).join(', then ')} yourself.`,
      },
    });
  } else {
    steps.push({
      element: '[data-tut="echoes"]',
      popover: {
        title: '5. Echoes Hold the Plates',
        description: brief.how,
      },
    });
  }
  return steps;
}

/**
 * Offline / backend-unavailable Ask Santa answer. It still uses the live
 * puzzle state (level, position, echoes, melody, gates, mistakes, previous
 * questions) and produces meaningfully different Normal / Extra / Beginner
 * guidance. The UI labels it "Saved hint · not live AI".
 */
export function buildSavedAskReply({
  question = '',
  mode = 'normal',
  levelId = 'first-echo',
  levelIndex = 0,
  levelName = '',
  objective = '',
  hint = '',
  santaIntro = '',
  challenge = '',
  melody = [],
  melodyProgress = 0,
  echoCount = 0,
  minEchoes = 1,
  playerPosition = null,
  gates = [],
  plates = [],
  switches = [],
  mistakes = 0,
  priorQuestions = [],
} = {}) {
  const q = String(question || '').toLowerCase();
  const safeMode = mode === 'extra' || mode === 'beginner' ? mode : 'normal';
  const notes = Array.isArray(melody) ? melody.map((n) => String(n).toUpperCase()) : [];
  const progress = Math.max(0, Number(melodyProgress) || 0);
  const nextNote = notes.length > 0 && progress < notes.length ? notes[progress] : '';
  const brief = getLevelBrief(levelId, {
    levelName,
    objective,
    hint,
    santaIntro,
    challenge,
    melody: notes,
  });
  const pos = playerPosition && Number.isFinite(playerPosition.x) && Number.isFinite(playerPosition.y)
    ? `(${playerPosition.x}, ${playerPosition.y})`
    : 'somewhere in the room';
  const echoes = Math.max(0, Number(echoCount) || 0);
  const needEchoes = Math.max(1, Number(minEchoes) || 1);
  const closedGate = (Array.isArray(gates) ? gates : []).find((g) => g && g.open === false) || null;
  const activePlates = (Array.isArray(plates) ? plates : [])
    .filter((p) => p && p.active)
    .map((p) => p.id);
  const litSwitches = (Array.isArray(switches) ? switches : [])
    .filter((s) => s && s.latched)
    .map((s) => s.id);
  const openGates = (Array.isArray(gates) ? gates : []).filter((g) => g && g.open).length;
  const totalGates = Array.isArray(gates) ? gates.length : 0;

  const missing = [];
  if (closedGate) {
    const reqPlates = Array.isArray(closedGate.requiresPlates) ? closedGate.requiresPlates : [];
    const reqSwitches = Array.isArray(closedGate.requiresSwitches) ? closedGate.requiresSwitches : [];
    for (const plateId of reqPlates) {
      if (!activePlates.includes(plateId)) missing.push(`plate ${plateId} held`);
    }
    for (const swId of reqSwitches) {
      if (!litSwitches.includes(swId)) missing.push(`lantern ${swId} lit`);
    }
    if (closedGate.requiresMelody && notes.length > 0 && progress < notes.length) {
      missing.push(`bells played in order (${notes.join(' → ')})`);
    }
  }
  const missingText = missing.length > 0 ? missing.join(', ') : '';

  const answerAction = () => {
    if (notes.length > 0) {
      if (progress === 0 && echoes === 0) {
        return `Use the Arrow keys or WASD to walk all the way onto the ${notes[0]} bell.`;
      }
      if (progress === 0 && echoes > 0) {
        return `Press Space to wait one turn so your echo can ring ${notes[0]}.`;
      }
      if (nextNote) {
        return `Use the Arrow keys or WASD to walk onto the ${nextNote} bell.`;
      }
      return 'Walk through the open gate toward the Christmas tree.';
    }
    if (echoes === 0) {
      return 'Use the Arrow keys or WASD to walk onto the first glowing floor plate.';
    }
    return 'Keep moving toward the tree gate using the Arrow keys, and watch the glowing lock.';
  };

  const stateSummary = `You are at ${pos} with ${echoes} of ${needEchoes} needed echo${needEchoes === 1 ? '' : 'es'}, ${openGates}/${totalGates} gates open, and ${Math.max(0, Number(mistakes) || 0)} mistake${Number(mistakes) === 1 ? '' : 's'} recorded.`;
  const melodySummary = notes.length > 0
    ? `The bell order is ${notes.join(' → ')}; ${nextNote ? `${nextNote} is next` : 'all notes are played'}.`
    : '';
  const gateSummary = closedGate
    ? `Gate ${closedGate.id} is still locked${missingText ? ` — missing: ${missingText}` : ''}.`
    : (totalGates > 0 ? 'All gates are open.' : '');

  const asksPrevious = /what did i ask|what did i say|last question|previous question|remember what/.test(q);
  if (asksPrevious && priorQuestions.length > 0) {
    const lastQ = priorQuestions[priorQuestions.length - 1];
    if (safeMode === 'normal') {
      return `You asked me: “${lastQ}”. I remember — and right now ${stateSummary}`;
    }
    if (safeMode === 'extra') {
      return `You asked me: “${lastQ}”. I remember our earlier questions. ${stateSummary} ${melodySummary} ${gateSummary} Next steps: ${hint || brief.how}`.trim();
    }
    return `I remember! You asked me: “${lastQ}”. Let's take one small step now: ${answerAction()} Tell me when you finish that step!`;
  }

  const asksStory = /mistlewick|why am i|why are we|why this level|story|who are you|what happened/.test(q);
  const asksBell = /bell|melody|note|choir|order/.test(q);
  const asksEcho = /echo|ghost|rewind/.test(q);
  const asksGate = /gate|open|blocked|stuck|why won/.test(q);
  const asksMistake = /mistake|wrong|did i do|why did|what now|what should i do|where am i|help/.test(q);

  if (safeMode === 'normal') {
    if (asksStory) return `Saved hint: ${brief.why} Your goal: ${brief.goal}`;
    if (asksBell && notes.length > 0) {
      return nextNote
        ? `Saved hint: the bells must sing in order, and ${nextNote} comes next.`
        : 'Saved hint: every bell has sung — walk through the open gate to the tree!';
    }
    if (asksEcho) {
      return echoes === 0
        ? 'Saved hint: press R after a useful walk to leave an echo. You have 0 echoes so far.'
        : `Saved hint: you have ${echoes} echo${echoes === 1 ? '' : 'es'} and need ${needEchoes}.`;
    }
    if (asksGate) {
      if (missingText) return `Saved hint: something is still missing — ${missing[0]}!`;
      return `Saved hint: ${hint || brief.first}`;
    }
    if (asksMistake) {
      return `Saved hint: no worries — ${stateSummary} Try this clue: ${hint || brief.first}`;
    }
    const extraClue = nextNote ? ` Next bell: ${nextNote}.` : '';
    return `Saved hint: ${hint || brief.first}${extraClue}`.trim();
  }

  if (safeMode === 'extra') {
    if (asksStory) {
      return `Saved hint (detailed). Why you are here: ${brief.why} Your goal: ${brief.goal} How this room works: ${brief.how} ${stateSummary} First step: ${brief.first}`;
    }
    if (asksBell && notes.length > 0) {
      if (progress === 0) {
        return `Saved hint (detailed). ${melodySummary} You cannot reach ${notes[0]} first because the other bells lie in the way: walk past them to ${notes[0]}, press R to leave an echo, let the echo ring ${notes[0]}, then ring ${notes.slice(1).join(', then ')} yourself. ${stateSummary}`;
      }
      return `Saved hint (detailed). ${melodySummary} ${stateSummary} Let your echo carry the earlier notes while you ring the next one; press R on a new useful walk if you need another echo.`;
    }
    if (asksEcho) {
      return `Saved hint (detailed). Rewind with R sends you back to the start and leaves a glowing echo that repeats your last walk. Echoes cannot press R or think for you. ${stateSummary} ${gateSummary} First step: ${brief.first}`;
    }
    if (asksGate || asksMistake) {
      return `Saved hint (detailed). ${gateSummary} ${stateSummary} ${melodySummary} Why you are here: ${brief.why} Next steps: ${hint || brief.how}`;
    }
    return `Saved hint (detailed). Why you are here: ${brief.why} Goal: ${brief.goal} ${gateSummary} ${stateSummary} ${melodySummary} Next steps: ${hint || brief.how}`.replace(/\s+/g, ' ').trim();
  }

  // Beginner: teach exactly one action and wait for the player's reply.
  if (asksStory) {
    return `Let's take one small step! ${brief.why} First, ${answerAction()} Tell me when you finish that step, and I will give you the next one.`;
  }
  return `Let's do one step at a time. ${answerAction()} Tell me when you finish that step, and I will give you the next one.`;
}

async function copyTextToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy.
    }
  }

  try {
    if (typeof document === 'undefined') return false;
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    area.style.top = '0';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
    area.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

function buildProtoBadgeHtml(protoLabel, buildId, extraClass = '', showProto = true) {
  if (!showProto) return '';
  const srText = buildId === 'LOCAL'
    ? `Prototype ${PROTOTYPE_ID}, local build`
    : `Prototype ${PROTOTYPE_ID}, build ${buildId}`;
  return `<span class="eoc-proto-label ${extraClass}" aria-label="${escapeHtml(srText)}">${escapeHtml(protoLabel)}</span>`;
}

export function createGameUI(root, options = {}) {
  if (!root || !(root instanceof HTMLElement)) {
    throw new Error('createGameUI requires a valid container HTMLElement');
  }

  // Levels and chapters are supplied by the game engine; never duplicate manifests here.
  const levels = Array.isArray(options.levels) ? options.levels : [];
  const chapters = Array.isArray(options.chapters) ? options.chapters : [];
  const buildId = options.buildId !== undefined ? normalizeBuildId(options.buildId) : BUILD_ID;
  const protoLabel = formatPrototypeLabel(buildId);
  const showProto = shouldShowPrototypeLabel(buildId, { showOverride: options.showPrototypeLabel });
  const backend = options.backendClient || createBackendClient({ baseUrl: options.apiBaseUrl });
  let lastVoiceEvent = null;
  const santa = options.santa || createSantaStoryteller({
    aiEndpoint: options.santaApiUrl
      || (typeof backend.getDialogueUrl === 'function' ? backend.getDialogueUrl() : undefined),
    voiceEndpoint: options.santaVoiceUrl
      || (typeof backend.getVoiceUrl === 'function' ? backend.getVoiceUrl() : undefined),
    voiceRequest: typeof backend.synthesizeVoice === 'function'
      ? (args) => backend.synthesizeVoice(args)
      : undefined,
    voiceMuted: options.voiceMuted,
    onVoiceStatus: (event) => {
      lastVoiceEvent = event;
      updateVoiceStatusDom();
    },
  });

  const autoAnimateFn = options.autoAnimate
    || (typeof globalThis !== 'undefined' ? globalThis.__ECHOES_AUTO_ANIMATE__ : null);

  const driverFactory = options.driver
    || (typeof globalThis !== 'undefined' ? (globalThis.driver?.js?.driver || globalThis.driver) : null);

  const callbacks = {
    onPlay: options.onPlay || (() => {}),
    onSelectLevel: options.onSelectLevel || (() => {}),
    onRestartRoom: options.onRestartRoom || (() => {}),
    onRewind: options.onRewind || (() => {}),
    onPauseToggle: options.onPauseToggle || (() => {}),
    onHint: options.onHint || (() => {}),
    onNextLevel: options.onNextLevel || (() => {}),
    onMuteToggle: options.onMuteToggle || (() => {}),
    onMusicToggle: options.onMusicToggle || (() => {}),
    onSfxToggle: options.onSfxToggle || (() => {}),
    onMoveInput: options.onMoveInput || (() => {}),
    onReturnToTitle: options.onReturnToTitle || (() => {}),
    onTutorialComplete: options.onTutorialComplete || (() => {}),
    onUiSound: options.onUiSound || (() => {}),
    onLayoutChange: options.onLayoutChange || (() => {}),
  };

  let state = {
    screen: 'title',
    levelIndex: 0,
    levelName: levels[0]?.name || '',
    levelSubtitle: levels[0]?.subtitle || '',
    objective: levels[0]?.objective || '',
    hint: '',
    treeTier: 0,
    turn: 0,
    canRewind: false,
    minEchoes: 1,
    echoes: [],
    melody: [],
    melodyProgress: 0,
    stats: { totalTurns: 0, totalEchoes: 0, completedLevels: [] },
  };
  let modalView = null; // null | 'levelSelect' | 'instructions' | 'audio' | 'confirmRestart' | 'playChoice'
  let reducedMotion = loadReducedMotionPref();
  applyReducedMotionPref(reducedMotion);
  let savedProgress = loadSavedProgress(levels);
  const getContinueLevelIndex = () => resolveContinueLevelIndex(levels, savedProgress);
  let expandedChapterId = null;
  let muted = !!options.muted;
  let musicMuted = Boolean(options.musicMuted ?? getActiveAudio()?.isMusicMuted?.() ?? false);
  let sfxMuted = Boolean(options.sfxMuted ?? getActiveAudio()?.isSfxMuted?.() ?? false);
  let activeTutorialCleanup = null;
  let autoAnimateControllers = [];
  const keyHighlightTimers = new Map();
  let copyStatusText = '';
  let copyFallbackText = '';
  let copyResetTimer = null;
  let melodyResetTimer = null;
  let melodyResetNotice = '';
  let levelBriefDismissed = false;
  let lastBriefKey = '';
  let lastEchoCount = -1;
  let lastTurn = -1;
  let lastLevelIndex = -1;
  let lastMelodyProgress = 0;
  let lastModalView = null;
  let santaVisible = false;
  let santaCollapsed = false;
  let santaText = '';
  let layoutRafId = 0;
  let layoutResizeObserver = null;
  let lastReportedInsets = '';
  let santaCardMeta = {
    provider: 'script-fallback',
    isLiveAi: false,
    source: 'script',
    label: 'Saved Hint',
  };
  let santaLineToken = 0;
  let santaHasSpokenTitle = false;
  let landingVisible = options.skipLanding ? false : true;
  let landingTransitioning = false;
  let landingTransitionTimer = null;
  let isReturningVisitor = loadHasVisited() || Boolean(savedProgress);
  if (!isReturningVisitor) {
    saveHasVisited();
  }
  let welcomeBubbleDone = false;
  let welcomeBubbleState = 'hidden'; // 'hidden' | 'showing' | 'fading'
  let welcomeFadeTimer = null;
  let welcomeHideTimer = null;
  let welcomeBubbleShownAt = 0;
  let welcomeBubbleMinShowMs = 3600;
  let santaChatOpen = false;
  let santaGuidanceMode = 'normal';
  let santaSuggestedMode = null;
  let santaChatMessages = []; // { role: 'player' | 'santa', text, mode?, provider?, isLiveAi?, sourceLabel? }
  let santaChatPending = false;
  let santaMicActive = false;
  let activeRecognition = null;
  let trackedRecentMoves = [];
  let trackedRecentMistakes = [];
  let trackedAttempts = 1;
  let trackedRewinds = 0;
  let trackedMistakes = 0;
  let trackedLevelStartMs = Date.now();
  let lastPlayerPosKey = '';
  let lastSantaLevelIntro = -1;
  let lastProcessedActionSeq = 0;
  let lastBlockedReactionAt = 0;

  // Build persistent shell so AutoAnimate & focus remain stable across updates
  root.classList.add('eoc-ui-root');
  root.innerHTML = `
    <div class="eoc-hud" data-role="hud" aria-label="Game status">
      <div class="eoc-hud-left">
        <div class="eoc-glass eoc-level-badge">
          <div class="eoc-tree-progress" data-role="tree-progress" aria-label="Tree light progress"></div>
          <div class="eoc-level-text">
            <span class="eoc-kicker" data-role="level-subtitle">Level 1</span>
            <h2 class="eoc-level-title" data-role="level-title"></h2>
          </div>
        </div>
        <div class="eoc-glass eoc-objective" data-role="objective" aria-live="polite"></div>
        <div class="eoc-hud-proto">${buildProtoBadgeHtml(protoLabel, buildId, '', showProto)}</div>
      </div>

      <div class="eoc-hud-right">
        <div class="eoc-glass eoc-lives-pill" data-role="lives-pill" aria-label="Lives remaining">
          <span class="eoc-stat-label">Lives</span>
          <div class="eoc-lives-hearts" data-role="lives-hearts">♥♥♥♥♥</div>
        </div>

        <div class="eoc-glass eoc-stat-pill" aria-label="Turns taken">
          <span class="eoc-stat-label">Turns</span>
          <span class="eoc-stat-value" data-role="turn-count">0</span>
        </div>

        <div class="eoc-glass eoc-echo-panel" data-tut="echoes" aria-label="Recorded echoes">
          <div class="eoc-echo-header">
            <span class="eoc-stat-label">Echoes</span>
            <span class="eoc-stat-value" data-role="echo-count">0</span>
          </div>
          <div class="eoc-echo-meta">
            <span class="eoc-echo-goal" data-role="echo-goal">Need 1</span>
            <div class="eoc-echo-pips" data-role="echo-pips" aria-live="polite"></div>
          </div>
        </div>

        <div class="eoc-hud-actions">
          <button type="button" class="eoc-icon-btn" data-action="toggle-santa-chat" aria-label="Ask Santa" title="Ask Santa">${ICONS.santa}</button>
          <button type="button" class="eoc-icon-btn" data-action="hint" aria-label="Show or hide hint" title="Hint (H)">${ICONS.help}</button>
          <button type="button" class="eoc-icon-btn" data-action="mute" aria-label="Toggle sound" aria-pressed="false" title="Mute (M)">${ICONS.soundOn}</button>
          <button type="button" class="eoc-icon-btn" data-action="pause" aria-label="Pause game" title="Pause (Esc)">${ICONS.pause}</button>
        </div>
      </div>
    </div>

    <div class="eoc-bottom-dock" data-role="bottom-dock">
      <aside class="eoc-companion-rail" data-role="companion-rail" hidden aria-label="Santa guide and dialogue">
        <div class="eoc-level-brief" data-role="level-brief" hidden aria-label="Room briefing" role="note">
          <div class="eoc-level-brief-head">
            <span class="eoc-level-brief-kicker">Before you step in</span>
            <button type="button" class="eoc-btn eoc-btn-primary eoc-btn-sm" data-action="dismiss-level-brief">Got It</button>
          </div>
          <div class="eoc-level-brief-lines">
            <p><strong>Why you are here:</strong> <span data-brief="why"></span></p>
            <p><strong>Your goal:</strong> <span data-brief="goal"></span></p>
            <p><strong>How this room works:</strong> <span data-brief="how"></span></p>
            <p><strong>First step:</strong> <span data-brief="first"></span></p>
          </div>
        </div>

        <div class="eoc-santa-card" data-role="santa-card" hidden aria-label="Santa storyteller">
          <div class="eoc-santa-avatar">${ICONS.santa}</div>
          <div class="eoc-santa-body">
            <div class="eoc-santa-top">
              <span class="eoc-santa-name">Santa</span>
              <div class="eoc-santa-controls">
                <button type="button" class="eoc-santa-btn eoc-santa-detail-btn" data-action="santa-voice" aria-pressed="true">Voice: On</button>
                <button type="button" class="eoc-santa-btn eoc-santa-detail-btn" data-action="santa-replay">Replay</button>
                <button type="button" class="eoc-santa-btn eoc-santa-detail-btn" data-action="santa-skip">Skip</button>
                <button type="button" class="eoc-santa-btn eoc-santa-collapse-btn" data-action="santa-collapse" aria-expanded="true" aria-label="Minimize Santa dialogue">Hide</button>
              </div>
            </div>
            <div class="eoc-santa-meta">
              ${renderSourceBadgeMarkup(santaCardMeta, 'santa-card-source')}
              ${renderVoiceStatusMarkup()}
            </div>
            <p class="eoc-santa-text" data-role="santa-text" role="status" aria-live="polite"></p>
          </div>
        </div>
      </aside>

      <div class="eoc-glass eoc-melody-bar" data-role="melody-bar" hidden aria-live="polite" aria-label="Melody progress"></div>

      <div class="eoc-whisper" data-role="whisper" aria-live="polite"></div>

      <div class="eoc-controls-bar">
        <div class="eoc-glass eoc-key-strip" aria-label="Keyboard shortcuts">
          <span class="eoc-key-group" data-tut="move" data-key="move">
            <kbd>WASD</kbd><kbd>Arrows</kbd><span>Move</span>
          </span>
          <span class="eoc-key-group" data-tut="wait" data-key="wait">
            <kbd>Space</kbd><span>Wait</span>
          </span>
          <span class="eoc-key-group" data-tut="rewind" data-key="rewind">
            <kbd>R</kbd><span>Rewind</span>
          </span>
          <span class="eoc-key-group" data-key="restart">
            <kbd>Backspace</kbd><span>Restart</span>
          </span>
          <span class="eoc-key-group" data-key="hint">
            <kbd>H</kbd><span>Hint</span>
          </span>
          <span class="eoc-key-group" data-key="mute">
            <kbd>M</kbd><span>Mute</span>
          </span>
          <span class="eoc-key-group" data-key="pause">
            <kbd>Esc</kbd><span>Pause</span>
          </span>
        </div>

        <button type="button" class="eoc-bell-btn" data-action="rewind" aria-label="Rewind and leave an echo" disabled>
          <span class="eoc-bell-icon">${ICONS.bell}</span>
          <span>Rewind</span>
        </button>
      </div>

      <div class="eoc-touch-pad" aria-label="Touch controls">
        <button type="button" class="eoc-dpad-btn" data-dir="up" aria-label="Move up">▲</button>
        <div class="eoc-dpad-mid">
          <button type="button" class="eoc-dpad-btn" data-dir="left" aria-label="Move left">◀</button>
          <button type="button" class="eoc-dpad-btn eoc-dpad-wait" data-dir="wait" aria-label="Wait one turn">•</button>
          <button type="button" class="eoc-dpad-btn" data-dir="right" aria-label="Move right">▶</button>
        </div>
        <button type="button" class="eoc-dpad-btn" data-dir="down" aria-label="Move down">▼</button>
      </div>
    </div>

    <div class="eoc-overlay-host" data-role="overlay-host"></div>
    <div class="eoc-tutorial-host" data-role="tutorial-host"></div>
  `;

  const elHud = root.querySelector('[data-role="hud"]');
  const elBottom = root.querySelector('[data-role="bottom-dock"]');
  const elTreeProgress = root.querySelector('[data-role="tree-progress"]');
  const elLevelSubtitle = root.querySelector('[data-role="level-subtitle"]');
  const elLevelTitle = root.querySelector('[data-role="level-title"]');
  const elObjective = root.querySelector('[data-role="objective"]');
  const elTurnCount = root.querySelector('[data-role="turn-count"]');
  const elLivesHearts = root.querySelector('[data-role="lives-hearts"]');
  const elEchoCount = root.querySelector('[data-role="echo-count"]');
  const elEchoGoal = root.querySelector('[data-role="echo-goal"]');
  const elEchoPips = root.querySelector('[data-role="echo-pips"]');
  const elCompanionRail = root.querySelector('[data-role="companion-rail"]');
  const elLevelBrief = root.querySelector('[data-role="level-brief"]');
  const elMelodyBar = root.querySelector('[data-role="melody-bar"]');
  const elSantaCard = root.querySelector('[data-role="santa-card"]');
  const elSantaText = root.querySelector('[data-role="santa-text"]');
  const elWhisper = root.querySelector('[data-role="whisper"]');
  const elOverlayHost = root.querySelector('[data-role="overlay-host"]');
  const elTutorialHost = root.querySelector('[data-role="tutorial-host"]');
  const btnMute = root.querySelector('[data-action="mute"]');
  const btnRewind = root.querySelector('.eoc-bell-btn[data-action="rewind"]');

  // Attach @formkit/auto-animate to appropriate DOM containers (never Canvas!)
  if (typeof autoAnimateFn === 'function') {
    const targets = [elEchoPips, elOverlayHost, elWhisper];
    for (const target of targets) {
      if (target) {
        try {
          const ctrl = autoAnimateFn(target, { duration: 220, easing: 'ease-out' });
          if (ctrl) autoAnimateControllers.push(ctrl);
        } catch {
          // Graceful fallback if injected function signature differs.
        }
      }
    }
  }

  function canRewindNow() {
    if (state.screen !== 'playing') return false;
    if (typeof state.canRewind === 'boolean') return state.canRewind;
    return Number(state.turn ?? 0) > 0;
  }

  function clearCopyFeedback() {
    if (copyResetTimer) {
      window.clearTimeout(copyResetTimer);
      copyResetTimer = null;
    }
    copyStatusText = '';
    copyFallbackText = '';
  }

  function getRunReportPayload() {
    if (state.screen === 'victory') {
      const finalIndex = Math.max(0, levels.length > 0 ? levels.length - 1 : (state.levelIndex ?? 0));
      return {
        levelIndex: finalIndex,
        turns: state.stats?.totalTurns ?? state.turn ?? 0,
        echoes: state.stats?.totalEchoes ?? (Array.isArray(state.echoes) ? state.echoes.length : 0),
        buildId,
      };
    }

    return {
      levelIndex: state.levelIndex ?? 0,
      turns: state.turn ?? 0,
      echoes: Array.isArray(state.echoes) ? state.echoes.length : 0,
      buildId,
    };
  }

  function updateCopyFeedbackDom() {
    const statusEl = elOverlayHost.querySelector('[data-role="copy-status"]');
    if (statusEl) {
      statusEl.textContent = copyStatusText;
      statusEl.classList.toggle('is-visible', Boolean(copyStatusText));
    }
    const fallbackEl = elOverlayHost.querySelector('[data-role="copy-fallback"]');
    if (fallbackEl) {
      fallbackEl.hidden = !copyFallbackText;
      const box = fallbackEl.querySelector('textarea');
      if (box) box.value = copyFallbackText;
    }
  }

  async function handleCopyRunReport() {
    const report = formatRunReport(getRunReportPayload());
    const ok = await copyTextToClipboard(report);

    if (copyResetTimer) window.clearTimeout(copyResetTimer);

    if (ok) {
      copyStatusText = 'Run report copied.';
      copyFallbackText = '';
      copyResetTimer = window.setTimeout(() => {
        copyStatusText = '';
        updateCopyFeedbackDom();
      }, 2800);
    } else {
      copyStatusText = 'Copy blocked. Select the report below.';
      copyFallbackText = report;
    }
    updateCopyFeedbackDom();
  }

  function updateMuteButton() {
    if (!btnMute) return;
    btnMute.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btnMute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    btnMute.title = muted ? 'Unmute (M)' : 'Mute (M)';
  }

  function updateRewindButton() {
    if (!btnRewind) return;
    const enabled = canRewindNow();
    btnRewind.disabled = !enabled;
    btnRewind.setAttribute('aria-disabled', enabled ? 'false' : 'true');
    btnRewind.title = enabled
      ? 'Rewind to start and leave an echo (R)'
      : 'Take a step first, then press R to rewind';
  }

  function buildSourceMeta(provider, isLiveAiFlag) {
    const p = String(provider || 'script-fallback');
    const desc = describeProvider(p);
    const isLive = typeof isLiveAiFlag === 'boolean' ? isLiveAiFlag : desc.isLiveAi;
    if (isLive) {
      return {
        provider: p,
        isLiveAi: true,
        source: 'ai',
        label: desc.isLiveAi ? desc.label : 'Live AI',
      };
    }
    if (p === 'safety-guard') {
      return { provider: p, isLiveAi: false, source: 'script', label: 'Saved safety reply' };
    }
    if (p === 'recorded') {
      return { provider: p, isLiveAi: false, source: 'recorded', label: 'Santa · Recorded Voice' };
    }
    return { provider: p, isLiveAi: false, source: 'script', label: 'Saved Hint' };
  }

  function renderSourceBadgeMarkup(meta, role) {
    const safeMeta = meta && meta.label ? meta : buildSourceMeta('script-fallback', false);
    return `<span class="eoc-source-badge" data-role="${escapeHtml(role)}" data-source="${safeMeta.source === 'ai' ? 'ai' : 'script'}">${escapeHtml(safeMeta.label)}</span>`;
  }

  function getVoiceDisplay() {
    const voiceOff = muted || Boolean(santa.isVoiceMuted?.());
    if (voiceOff) {
      return { status: 'off', label: 'Voice off — subtitles stay on screen', detail: '' };
    }
    const status = typeof santa.getVoiceStatus === 'function' ? santa.getVoiceStatus() : 'text-only';
    const error = typeof santa.getVoiceError === 'function' ? santa.getVoiceError() : '';
    const speaking = typeof santa.isSpeaking === 'function' ? Boolean(santa.isSpeaking()) : false;
    if (status === 'loading') {
      return { status: 'loading', label: 'Loading Santa’s natural voice…', detail: '' };
    }
    if (status === 'recorded') {
      return {
        status: 'recorded',
        label: speaking ? 'Playing recorded Santa voice' : 'Recorded Santa voice ready — tap Replay to hear it',
        detail: '',
      };
    }
    if (status === 'tts') {
      return {
        status: 'tts',
        label: speaking ? 'Playing natural Santa voice' : 'Natural Santa voice ready — tap Replay to hear it',
        detail: '',
      };
    }
    if (status === 'browser-fallback') {
      return {
        status: 'browser-fallback',
        label: speaking ? 'Playing device voice fallback' : 'Device voice ready — tap Replay to hear it',
        detail: '',
      };
    }
    return {
      status: 'text-only',
      label: error || 'Subtitles only — tap Replay to hear Santa',
      detail: error,
    };
  }

  function renderVoiceStatusMarkup(role = 'santa-voice-status') {
    const display = getVoiceDisplay();
    return `<span class="eoc-voice-status" data-role="${escapeHtml(role)}" data-voice-status="${escapeHtml(display.status)}" role="status" aria-live="polite">${escapeHtml(display.label)}</span>`;
  }

  function updateVoiceStatusDom() {
    const display = getVoiceDisplay();
    root.querySelectorAll('[data-role="santa-voice-status"], [data-role="santa-chat-voice-status"]').forEach((node) => {
      if (node.textContent !== display.label) node.textContent = display.label;
      node.setAttribute('data-voice-status', display.status);
      node.title = display.detail || '';
    });
    return display;
  }

  function updateInlineSantaDom(result) {
    const inlineBox = elOverlayHost.querySelector('.eoc-santa-inline');
    if (!inlineBox) return;
    const textEl = inlineBox.querySelector('[data-role="santa-inline-text"]');
    if (textEl && result && typeof result.text === 'string') textEl.textContent = result.text;
    const badge = inlineBox.querySelector('[data-role="santa-inline-source"]');
    if (badge) {
      badge.textContent = santaCardMeta.label;
      badge.setAttribute('data-source', santaCardMeta.source === 'ai' ? 'ai' : 'script');
    }
    const voiceBtn = inlineBox.querySelector('[data-action="santa-voice"]');
    if (voiceBtn) {
      const voiceOn = !muted && !santa.isVoiceMuted();
      voiceBtn.textContent = `Voice: ${voiceOn ? 'On' : 'Off'}`;
      voiceBtn.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
    }
    updateVoiceStatusDom();
  }

  function buildDialogueContext(extra = {}) {
    const levelId = state.levelId || levels[state.levelIndex ?? 0]?.id || 'first-echo';
    return {
      levelId,
      levelIndex: state.levelIndex ?? 0,
      levelName: state.levelName || '',
      objective: state.objective || '',
      melody: Array.isArray(state.melody) ? state.melody : [],
      melodyProgress: Number.isInteger(state.melodyProgress) ? state.melodyProgress : 0,
      turn: Number(state.turn ?? 0),
      echoCount: Array.isArray(state.echoes) ? state.echoes.length : 0,
      guidanceMode: santaGuidanceMode,
      progress: buildProgressForBackend(),
      ...extra,
    };
  }

  function fillLevelBrief(brief) {
    if (!elLevelBrief) return;
    elLevelBrief.querySelectorAll('[data-brief]').forEach((node) => {
      const key = node.getAttribute('data-brief');
      node.textContent = brief[key] || '';
    });
  }

  function renderHud() {
    const showHud = state.screen === 'playing' || state.screen === 'paused';
    elHud.classList.toggle('is-visible', showHud);
    elBottom.classList.toggle('is-visible', showHud && !modalView && !santaChatOpen);

    const levelNum = (state.levelIndex ?? 0) + 1;
    const meta = levels[state.levelIndex] || {};
    elLevelSubtitle.textContent = `Level ${levelNum}`;
    elLevelTitle.textContent = state.levelName || meta.name || `Level ${levelNum}`;
    elObjective.textContent = state.objective || meta.objective || '';
    elTreeProgress.innerHTML = ICONS.treeMini(state.treeTier ?? state.levelIndex ?? 0);

    const turnVal = Number(state.turn ?? 0);
    elTurnCount.textContent = String(turnVal);
    if (elLivesHearts) {
      const maxLives = Math.max(1, Number(state.maxLives ?? 5));
      const lives = Math.max(0, Math.min(maxLives, Number(state.lives ?? maxLives)));
      elLivesHearts.innerHTML = Array.from({ length: maxLives }, (_, i) => (
        `<span class="eoc-heart ${i < lives ? 'is-full' : 'is-lost'}" aria-hidden="true">${i < lives ? '♥' : '♡'}</span>`
      )).join('');
      elLivesHearts.setAttribute('aria-label', `${lives} of ${maxLives} lives remaining`);
    }
    if (lastTurn !== turnVal && lastTurn !== -1 && lastLevelIndex === state.levelIndex) {
      elTurnCount.classList.remove('eoc-bump');
      void elTurnCount.offsetWidth;
      elTurnCount.classList.add('eoc-bump');
    }
    lastTurn = turnVal;

    const echoes = Array.isArray(state.echoes) ? state.echoes : [];
    const requiredSlots = Number.isInteger(state.minEchoes) && state.minEchoes >= 1
      ? state.minEchoes
      : (state.levelId === 'echo-choir' ? 1 : Math.max(1, meta.minEchoes ?? 1));
    // Show actual recorded echo count clearly (never confusing "4/1").
    elEchoCount.textContent = String(echoes.length);
    if (elEchoGoal) {
      elEchoGoal.textContent = `Need ${requiredSlots}`;
    }

    if (
      echoes.length !== lastEchoCount ||
      lastLevelIndex !== state.levelIndex ||
      elEchoPips.children.length !== Math.max(requiredSlots, echoes.length)
    ) {
      const slotTotal = Math.max(requiredSlots, echoes.length);
      let html = '';
      for (let i = 0; i < slotTotal; i++) {
        if (i < echoes.length) {
          const color = ECHO_COLORS[i % ECHO_COLORS.length];
          const label = ROMAN[i] || String(i + 1);
          html += `<span class="eoc-echo-pip is-active" style="--pip-color:${color}" title="Echo ${label}">${label}</span>`;
        } else {
          html += `<span class="eoc-echo-pip is-empty" title="Echo slot ${i + 1} of ${requiredSlots}"></span>`;
        }
      }
      elEchoPips.innerHTML = html;
      lastEchoCount = echoes.length;
    }

    lastLevelIndex = state.levelIndex ?? 0;

    const hintText = state.hint || '';
    elWhisper.textContent = hintText;
    elWhisper.classList.toggle('is-visible', Boolean(hintText));

    // Echo Choir melody progress bar & non-blocking simple English intro
    const melody = Array.isArray(state.melody) ? state.melody : [];
    const progress = Number.isInteger(state.melodyProgress) ? Math.max(0, state.melodyProgress) : 0;
    const isMelodyLevel = melody.length > 0;
    if (elMelodyBar) {
      elMelodyBar.hidden = !showHud || !isMelodyLevel;
      if (isMelodyLevel) {
        const complete = progress >= melody.length;
        const notesHtml = melody.map((note, idx) => {
          const upper = String(note).toUpperCase();
          const cls = idx < progress
            ? 'is-done'
            : (idx === progress && !complete ? 'is-next' : '');
          const arrow = idx < melody.length - 1 ? '<span class="eoc-melody-arrow" aria-hidden="true">→</span>' : '';
          return `<span class="eoc-note-pill eoc-note-${escapeHtml(upper.toLowerCase())} ${cls}" aria-label="Note ${escapeHtml(upper)} ${idx < progress ? 'played' : (idx === progress ? 'next' : 'waiting')}">♪ ${escapeHtml(upper)}</span>${arrow}`;
        }).join('');
        const statusHtml = complete
          ? '<span class="eoc-melody-status is-complete">Gate open!</span>'
          : (melodyResetNotice
              ? `<span class="eoc-melody-status is-reset">${escapeHtml(melodyResetNotice)}</span>`
              : `<span class="eoc-melody-status">${progress}/${melody.length}</span>`);
        elMelodyBar.innerHTML = `<span class="eoc-melody-label">Play in order:</span><div class="eoc-melody-notes">${notesHtml}</div>${statusHtml}`;
        elMelodyBar.classList.toggle('is-complete', complete);
        elMelodyBar.classList.toggle('is-reset', Boolean(melodyResetNotice));
      }
    }
    if (elLevelBrief) {
      const briefLevelId = state.levelId || meta.id || 'first-echo';
      const showBrief = showHud
        && state.screen === 'playing'
        && !modalView
        && !santaChatOpen
        && !levelBriefDismissed;
      elLevelBrief.hidden = !showBrief;
      if (showBrief) {
        const briefKey = `${briefLevelId}:${state.levelIndex ?? 0}`;
        if (briefKey !== lastBriefKey) {
          lastBriefKey = briefKey;
          const brief = getLevelBrief(briefLevelId, {
            levelName: state.levelName || meta.name || '',
            objective: state.objective || meta.objective || meta.idea || '',
            hint: meta.hint || state.hint || '',
            santaIntro: meta.santaIntro || '',
            challenge: meta.challenge || '',
            melody,
          });
          fillLevelBrief(brief);
          elLevelBrief.setAttribute('aria-label', `Room briefing: ${state.levelName || meta.name || 'this room'}`);
        }
      }
    }

    updateMuteButton();
    updateRewindButton();
    renderSantaCard();
    scheduleLayoutMeasure();
  }

  function syncCompanionRailVisibility() {
    if (!elCompanionRail) return;
    const hasBrief = Boolean(elLevelBrief && !elLevelBrief.hidden);
    const hasSanta = Boolean(elSantaCard && !elSantaCard.hidden);
    elCompanionRail.hidden = !(hasBrief || hasSanta);
    root.classList.toggle('has-companion-rail', hasBrief || hasSanta);
  }

  function measureSafeInsetsNow() {
    layoutRafId = 0;
    const vw = typeof window !== 'undefined' ? (window.innerWidth || 1280) : 1280;
    const vh = typeof window !== 'undefined' ? (window.innerHeight || 720) : 720;

    if (state.screen === 'title' || state.screen === 'victory' || state.screen === 'levelComplete') {
      const zero = { top: 0, right: 0, bottom: 0, left: 0 };
      const key = '0,0,0,0';
      if (key !== lastReportedInsets) {
        lastReportedInsets = key;
        callbacks.onLayoutChange(zero);
      }
      return;
    }

    const hudRect = elHud?.getBoundingClientRect();
    const bottomRect = elBottom?.getBoundingClientRect();
    const top = hudRect && hudRect.height > 0 ? Math.ceil(hudRect.bottom) : 0;

    // Position the desktop side rail strictly between top HUD and bottom dock.
    const isSideMode = vw >= 1080 && vh >= 560;
    if (elCompanionRail) {
      const hudClearance = Math.max(16, top + 12);
      const dockControlsEl = elBottom?.querySelector('.eoc-controls-bar');
      const dockControlsRect = dockControlsEl?.getBoundingClientRect();
      const dockClearance = dockControlsRect && dockControlsRect.height > 0
        ? Math.max(16, Math.ceil(vh - dockControlsRect.top) + 12)
        : 92;
      root.style.setProperty('--eoc-hud-clearance', `${hudClearance}px`);
      root.style.setProperty('--eoc-dock-clearance', `${dockClearance}px`);
    }

    let right = 0;
    let bottom = 0;
    if (isSideMode) {
      // In side mode, bottom dock holds only controls/whisper/melody bar (rail is on the right).
      const controlsRect = elBottom?.querySelector('.eoc-controls-bar')?.getBoundingClientRect();
      const melodyRect = elMelodyBar && !elMelodyBar.hidden ? elMelodyBar.getBoundingClientRect() : null;
      const whisperRect = elWhisper && elWhisper.classList.contains('is-visible') ? elWhisper.getBoundingClientRect() : null;
      let bottomTop = controlsRect && controlsRect.height > 0 ? controlsRect.top : vh;
      if (melodyRect && melodyRect.height > 0) bottomTop = Math.min(bottomTop, melodyRect.top);
      if (whisperRect && whisperRect.height > 0) bottomTop = Math.min(bottomTop, whisperRect.top);
      bottom = Math.max(0, Math.ceil(vh - bottomTop));

      if (elCompanionRail && !elCompanionRail.hidden) {
        const railRect = elCompanionRail.getBoundingClientRect();
        if (railRect.width > 0) {
          right = Math.max(0, Math.ceil(vw - railRect.left));
        }
      }
    } else if (bottomRect && bottomRect.height > 0) {
      bottom = Math.max(0, Math.ceil(vh - bottomRect.top));
    }

    const next = { top, right, bottom, left: 0 };
    const key = `${next.top},${next.right},${next.bottom},${next.left}`;
    if (key !== lastReportedInsets) {
      lastReportedInsets = key;
      callbacks.onLayoutChange(next);
    }
  }

  function scheduleLayoutMeasure() {
    if (typeof window === 'undefined') return;
    if (layoutRafId) return;
    if (typeof window.requestAnimationFrame === 'function') {
      layoutRafId = window.requestAnimationFrame(measureSafeInsetsNow);
    } else {
      layoutRafId = window.setTimeout(measureSafeInsetsNow, 16);
    }
  }

  function buildCopyFeedbackMarkup() {
    return `
      <p class="eoc-copy-status ${copyStatusText ? 'is-visible' : ''}" data-role="copy-status" role="status" aria-live="polite">${escapeHtml(copyStatusText)}</p>
      <div class="eoc-copy-fallback" data-role="copy-fallback" ${copyFallbackText ? '' : 'hidden'}>
        <textarea readonly rows="5" aria-label="Run report text">${escapeHtml(copyFallbackText)}</textarea>
      </div>
    `;
  }

  function renderSantaCard() {
    if (!elSantaCard || !elSantaText) return;
    const show = santaVisible && Boolean(santaText) && state.screen === 'playing' && !modalView && !santaChatOpen;
    elSantaCard.hidden = !show;
    elSantaCard.classList.toggle('is-collapsed', santaCollapsed);
    elSantaText.textContent = santaText;
    const collapseBtn = elSantaCard.querySelector('[data-action="santa-collapse"]');
    if (collapseBtn) {
      collapseBtn.textContent = santaCollapsed ? 'Show' : 'Hide';
      collapseBtn.setAttribute('aria-expanded', santaCollapsed ? 'false' : 'true');
      collapseBtn.setAttribute('aria-label', santaCollapsed ? 'Show Santa dialogue' : 'Minimize Santa dialogue');
    }
    const sourceBadge = elSantaCard.querySelector('[data-role="santa-card-source"]');
    if (sourceBadge) {
      sourceBadge.textContent = santaCardMeta.label;
      sourceBadge.setAttribute('data-source', santaCardMeta.source === 'ai' ? 'ai' : 'script');
    }
    const voiceBtn = elSantaCard.querySelector('[data-action="santa-voice"]');
    if (voiceBtn) {
      const voiceOn = !muted && !santa.isVoiceMuted();
      voiceBtn.textContent = `Voice: ${voiceOn ? 'On' : 'Off'}`;
      voiceBtn.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
    }
    syncCompanionRailVisibility();
    updateVoiceStatusDom();
    scheduleLayoutMeasure();
  }

  function applySantaAvatarPose(pose) {
    const cls = `pose-${pose}`;
    root.querySelectorAll('.eoc-santa-avatar').forEach((node) => {
      node.classList.remove(
        'pose-idle',
        'pose-worried',
        'pose-talking',
        'pose-thinking',
        'pose-pointing',
        'pose-happy',
        'pose-dancing',
        'pose-victoryDance'
      );
      node.classList.add(cls);
    });
  }

  function showSantaLine(context, {
    autoSpeak = true,
    pose = 'talking',
    poseDurationMs = 3600,
    force = false,
    mood = '',
    scriptOnly = false,
  } = {}) {
    const token = ++santaLineToken;
    const fullContext = buildDialogueContext(context);
    const fallbackMood = context.type === 'victory' || context.type === 'campaignVictory'
      ? 'celebrating'
      : context.type === 'hint'
        ? 'thinking'
        : context.type === 'encouragement'
          ? 'happy'
          : 'warm';
    let spoke = false;

    const applyResult = (result) => {
      if (!result || result.skipped || token !== santaLineToken) return;
      santaVisible = true;
      santaCardMeta = buildSourceMeta(result.provider, result.isLiveAi);
      setSantaPose(pose, poseDurationMs);
      santaText = result.text;
      renderSantaCard();
      applySantaAvatarPose(getSantaPose());
      if (state.screen === 'title' && !landingVisible) {
        const dashNote = elOverlayHost.querySelector('[data-role="dash-santa-note-text"]');
        if (dashNote) dashNote.textContent = result.text;
        const dashSource = elOverlayHost.querySelector('[data-role="santa-dash-source"]');
        if (dashSource) {
          dashSource.textContent = santaCardMeta.label;
          dashSource.setAttribute('data-source', santaCardMeta.source === 'ai' ? 'ai' : 'script');
        }
      }
      if (state.screen === 'levelComplete' || state.screen === 'victory') {
        updateInlineSantaDom(result);
      }
    };

    const speakOnce = (result) => {
      if (spoke || !autoSpeak || !result || result.skipped) return;
      spoke = true;
      if (muted || santa.isVoiceMuted()) return;
      const isIntroRecording = result.type === 'title' || result.type === 'intro';
      santa.speak(result.text, result.clipKey, {
        force,
        mood: result.mood || mood || fallbackMood,
        localOnly: isIntroRecording,
      });
    };

    Promise.resolve(santa.requestDialogue(fullContext, (result) => {
      // Show subtitles immediately (saved script first, then the live AI update).
      // Script-only title/intro lines speak right away so the click that opened
      // them still counts as the user gesture for browser autoplay rules.
      applyResult(result);
      if (scriptOnly) speakOnce(result);
    }, { force, scriptOnly })).then((finalResult) => {
      if (token !== santaLineToken) return;
      if (!finalResult || finalResult.skipped) return;
      applyResult(finalResult);
      if (!scriptOnly) speakOnce(finalResult);
    });
  }

  function buildSantaInlineBox() {
    const voiceOn = !muted && !santa.isVoiceMuted();
    return `
      <div class="eoc-santa-inline" aria-label="Santa says">
        <div class="eoc-santa-avatar">${ICONS.santa}</div>
        <div class="eoc-santa-body">
          <div class="eoc-santa-top">
            <span class="eoc-santa-name">Santa</span>
            <div class="eoc-santa-controls">
              <button type="button" class="eoc-santa-btn" data-action="santa-voice" aria-pressed="${voiceOn ? 'true' : 'false'}">Voice: ${voiceOn ? 'On' : 'Off'}</button>
              <button type="button" class="eoc-santa-btn" data-action="santa-replay">Replay</button>
              <button type="button" class="eoc-santa-btn" data-action="santa-skip">Skip</button>
            </div>
          </div>
          <div class="eoc-santa-meta">
            ${renderSourceBadgeMarkup(santaCardMeta, 'santa-inline-source')}
            ${renderVoiceStatusMarkup()}
          </div>
          <p class="eoc-santa-text" data-role="santa-inline-text" role="status" aria-live="polite">${escapeHtml(santaText)}</p>
        </div>
      </div>
    `;
  }

  function buildAudioToggleRow() {
    const active = getActiveAudio();
    const isMusicMuted = active?.isMusicMuted ? active.isMusicMuted() : musicMuted;
    const isSfxMuted = active?.isSfxMuted ? active.isSfxMuted() : sfxMuted;
    const isMasterMuted = active?.isMuted ? active.isMuted() : muted;
    const musicOn = !isMasterMuted && !isMusicMuted;
    const sfxOn = !isMasterMuted && !isSfxMuted;
    const voiceOn = !santa.isVoiceMuted();
    return `
      <div class="eoc-audio-row" role="group" aria-label="Audio settings">
        <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm eoc-audio-pill ${musicOn ? 'is-on' : 'is-off'}" data-action="toggle-music" aria-pressed="${musicOn ? 'true' : 'false'}">
          Music: ${musicOn ? 'On' : 'Off'}
        </button>
        <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm eoc-audio-pill ${sfxOn ? 'is-on' : 'is-off'}" data-action="toggle-sfx" aria-pressed="${sfxOn ? 'true' : 'false'}">
          Sound Effects: ${sfxOn ? 'On' : 'Off'}
        </button>
        <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm eoc-audio-pill ${voiceOn ? 'is-on' : 'is-off'}" data-action="santa-voice" aria-pressed="${voiceOn ? 'true' : 'false'}">
          Santa Voice: ${voiceOn ? 'On' : 'Off'}
        </button>
      </div>
    `;
  }

  function clearWelcomeBubbleTimers() {
    if (welcomeFadeTimer) {
      window.clearTimeout(welcomeFadeTimer);
      welcomeFadeTimer = null;
    }
    if (welcomeHideTimer) {
      window.clearTimeout(welcomeHideTimer);
      welcomeHideTimer = null;
    }
  }

  function hideWelcomeBubbleImmediately() {
    clearWelcomeBubbleTimers();
    welcomeBubbleState = 'hidden';
    santa.stopSpeaking?.();
    const bubble = elOverlayHost.querySelector('[data-role="santa-welcome-bubble"]');
    if (bubble) {
      bubble.hidden = true;
      bubble.classList.remove('is-visible', 'is-fading');
    }
  }

  function scheduleWelcomeFadeCheck(delayMs = 0) {
    if (welcomeFadeTimer) {
      window.clearTimeout(welcomeFadeTimer);
      welcomeFadeTimer = null;
    }
    if (welcomeBubbleState !== 'showing') return;
    welcomeFadeTimer = window.setTimeout(() => {
      welcomeFadeTimer = null;
      if (welcomeBubbleState !== 'showing') return;
      // Keep the subtitle bubble and its Replay/Skip controls visible while
      // Santa's title line is playing or waiting for a valid user gesture.
      const titleVoiceBusy = Boolean(
        santa.isSpeaking?.()
        || santa.hasPendingAutoSpeak?.()
        || santa.getVoiceStatus?.() === 'loading',
      );
      if (titleVoiceBusy) {
        scheduleWelcomeFadeCheck(200);
        return;
      }
      const elapsed = Date.now() - welcomeBubbleShownAt;
      const remaining = Math.max(0, welcomeBubbleMinShowMs - elapsed);
      if (remaining > 0) {
        scheduleWelcomeFadeCheck(remaining);
        return;
      }
      welcomeBubbleState = 'fading';
      const bubble = elOverlayHost.querySelector('[data-role="santa-welcome-bubble"]');
      if (bubble) {
        bubble.classList.add('is-fading');
      }
      welcomeHideTimer = window.setTimeout(() => {
        welcomeHideTimer = null;
        hideWelcomeBubbleImmediately();
      }, reducedMotion ? 50 : 560);
    }, Math.max(0, delayMs));
  }

  function startWelcomeBubbleOnce() {
    if (welcomeBubbleDone || state.screen !== 'title' || modalView) return;
    welcomeBubbleDone = true;
    welcomeBubbleState = 'showing';
    welcomeBubbleShownAt = Date.now();
    welcomeBubbleMinShowMs = reducedMotion ? 3200 : 3600;
    clearWelcomeBubbleTimers();
    scheduleWelcomeFadeCheck(welcomeBubbleMinShowMs);
  }

  function buildAudioSettingsOverlay() {
    const active = getActiveAudio();
    const isMusicMuted = active?.isMusicMuted ? active.isMusicMuted() : musicMuted;
    const isSfxMuted = active?.isSfxMuted ? active.isSfxMuted() : sfxMuted;
    const isMasterMuted = active?.isMuted ? active.isMuted() : muted;
    const musicOn = !isMasterMuted && !isMusicMuted;
    const sfxOn = !isMasterMuted && !isSfxMuted;
    const voiceOn = !santa.isVoiceMuted();
    const musicPct = Math.round((active?.getMusicVolume?.() ?? 0.65) * 100);
    const sfxPct = Math.round((active?.getSfxVolume?.() ?? 0.85) * 100);
    const voicePct = Math.round((santa.getVoiceVolume?.() ?? 0.92) * 100);
    const browserFallback = santa.isBrowserSpeechAllowed?.() ?? false;
    const hasVoiceService = santa.hasVoiceService?.() ?? false;
    const voiceNote = hasVoiceService
      ? 'Santa uses a natural server voice (OpenAI TTS) and falls back to the saved "Ho ho ho!" recording where available. If the voice service fails, subtitles stay on screen and the status below tells you honestly.'
      : 'Santa’s natural server voice is not connected right now. Subtitles always show; use Test Santa to play the local “Ho ho ho!” recording.';
    const voiceStatusLine = hasVoiceService
      ? `Natural voice service connected.${browserFallback ? ' Browser device voice fallback is also on.' : ''}`
      : `Natural voice service unavailable.${browserFallback ? ' Browser device voice fallback is on.' : ''} Subtitles only for spoken lines.`;

    return `
      <div class="eoc-backdrop" data-action="close-modal">
        <div class="eoc-dialog eoc-dialog-wide" role="dialog" aria-modal="true" aria-labelledby="eoc-audio-heading">
          <div class="eoc-dialog-header">
            <div>
              <p class="eoc-kicker">Audio, Voice &amp; Motion</p>
              <h2 id="eoc-audio-heading">Settings</h2>
            </div>
            <button type="button" class="eoc-icon-btn" data-action="close-modal" aria-label="Close settings">✕</button>
          </div>

          <div class="eoc-mixer-grid">
            <div class="eoc-mixer-row">
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm eoc-audio-pill ${musicOn ? 'is-on' : 'is-off'}" data-action="toggle-music" aria-pressed="${musicOn ? 'true' : 'false'}">
                Music: ${musicOn ? 'On' : 'Off'}
              </button>
              <input type="range" min="0" max="100" value="${musicPct}" data-vol="music" aria-label="Music volume" />
              <span class="eoc-vol-val" data-vol-label="music">${musicPct}%</span>
            </div>

            <div class="eoc-mixer-row">
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm eoc-audio-pill ${sfxOn ? 'is-on' : 'is-off'}" data-action="toggle-sfx" aria-pressed="${sfxOn ? 'true' : 'false'}">
                Sound Effects: ${sfxOn ? 'On' : 'Off'}
              </button>
              <input type="range" min="0" max="100" value="${sfxPct}" data-vol="sfx" aria-label="Sound effects volume" />
              <span class="eoc-vol-val" data-vol-label="sfx">${sfxPct}%</span>
            </div>

            <div class="eoc-mixer-row">
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm eoc-audio-pill ${voiceOn ? 'is-on' : 'is-off'}" data-action="santa-voice" aria-pressed="${voiceOn ? 'true' : 'false'}">
                Santa Voice: ${voiceOn ? 'On' : 'Off'}
              </button>
              <input type="range" min="0" max="100" value="${voicePct}" data-vol="voice" aria-label="Santa voice volume" />
              <span class="eoc-vol-val" data-vol-label="voice">${voicePct}%</span>
            </div>
          </div>

          <div class="eoc-voice-note">
            <p><strong>Reduced Motion:</strong> Turn this on for calmer snow, lights, and Santa movement.</p>
            <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm ${reducedMotion ? 'is-on' : 'is-off'}" data-action="toggle-reduced-motion" aria-pressed="${reducedMotion ? 'true' : 'false'}">
              Reduced Motion: ${reducedMotion ? 'On' : 'Off'}
            </button>
          </div>

          <div class="eoc-voice-note">
            <div class="eoc-voice-note-copy">
              <p>${escapeHtml(voiceNote)}</p>
              <p class="eoc-voice-now">
                <span class="eoc-voice-now-label">Voice now:</span>
                ${renderVoiceStatusMarkup()}
              </p>
              <p class="eoc-voice-service-line">${escapeHtml(voiceStatusLine)}</p>
            </div>
            <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-action="toggle-browser-tts" aria-pressed="${browserFallback ? 'true' : 'false'}">
              Browser Voice Fallback: ${browserFallback ? 'On' : 'Off'}
            </button>
          </div>

          <div class="eoc-voice-note">
            <p><strong>Restart Game:</strong> Start a fresh journey from Level 1. We will ask before clearing your saved progress.</p>
            <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-action="ask-restart-game">
              Restart Game
            </button>
          </div>

          <div class="eoc-test-panel">
            <p class="eoc-kicker">Test Sounds</p>
            <div class="eoc-test-buttons">
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-test-sound="bell-c">C Bell</button>
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-test-sound="bell-g">G Bell</button>
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-test-sound="bell-e">E Bell</button>
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-test-sound="gate">Gate Open</button>
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-test-sound="lantern">Lantern</button>
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-test-sound="rewind">Rewind</button>
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-test-sound="victory">Victory Chime</button>
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-test-sound="santa">Test Santa</button>
            </div>
          </div>

          <div class="eoc-dialog-footer">
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="close-modal">Done</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildConfirmRestartOverlay() {
    return `
      <div class="eoc-backdrop" data-action="close-modal">
        <div class="eoc-dialog eoc-dialog-celebrate" role="dialog" aria-modal="true" aria-labelledby="eoc-restart-heading">
          <p class="eoc-kicker">Restart Game</p>
          <h2 id="eoc-restart-heading">Start a new Christmas journey?</h2>
          <p class="eoc-dialog-copy">Your saved game progress and echoes will be cleared.</p>
          <div class="eoc-dialog-footer">
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="close-modal">Go Back</button>
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="confirm-restart-game">Start New Game</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildPlayChoiceOverlay() {
    const campaignComplete = isCampaignComplete(levels, savedProgress);
    const lvlNum = campaignComplete
      ? levels.length
      : Math.min(levels.length || 4, getContinueLevelIndex() + 1);
    const savedName = savedProgress?.levelName || levels[savedProgress?.levelIndex ?? 0]?.name || `Level ${lvlNum}`;
    return `
      <div class="eoc-backdrop" data-action="close-modal">
        <div class="eoc-dialog eoc-dialog-celebrate" role="dialog" aria-modal="true" aria-labelledby="eoc-choice-heading">
          ${campaignComplete
            ? `
              <p class="eoc-kicker">Campaign Complete</p>
              <h2 id="eoc-choice-heading">Every Light Shines</h2>
              <p class="eoc-dialog-copy">All ${levels.length} levels are complete. Would you like to see the ending again, start fresh, or select a level?</p>
              <div class="eoc-menu-stack">
                <button type="button" class="eoc-btn eoc-btn-primary" data-action="view-ending">See Campaign Ending Again</button>
                <button type="button" class="eoc-btn eoc-btn-ghost" data-action="ask-restart-game">Start Fresh</button>
                <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-levels">Select Level</button>
                <button type="button" class="eoc-btn eoc-btn-ghost" data-action="close-modal">Go Back</button>
              </div>
            `
            : `
              <p class="eoc-kicker">Saved Progress Found</p>
              <h2 id="eoc-choice-heading">Welcome Back!</h2>
              <p class="eoc-dialog-copy">You were at Level ${lvlNum}: ${escapeHtml(savedName)}. Would you like to continue or start fresh?</p>
              <div class="eoc-menu-stack">
                <button type="button" class="eoc-btn eoc-btn-primary" data-action="continue-game">Continue Level ${lvlNum}</button>
                <button type="button" class="eoc-btn eoc-btn-ghost" data-action="ask-restart-game">Start Fresh</button>
                <button type="button" class="eoc-btn eoc-btn-ghost" data-action="close-modal">Go Back</button>
              </div>
            `}
        </div>
      </div>
    `;
  }

  function triggerDashboardDialogue() {
    if (state.screen !== 'title' || landingVisible || santaHasSpokenTitle) return;
    santaHasSpokenTitle = true;
    showSantaLine(
      { type: 'title' },
      { autoSpeak: true, pose: 'worried', poseDurationMs: 4200, mood: 'worried' },
    );
  }

  function cancelPendingDashboardSpeech() {
    santaLineToken += 1;
    santa.stopSpeaking?.();
    santaVisible = false;
  }

  function buildLandingOverlay() {
    return `
      <section class="eoc-landing ${landingTransitioning ? 'is-exiting' : ''}" data-role="landing-screen" aria-label="Echoes of Christmas opening screen">
        <img
          class="eoc-landing-bg"
          src="./images/christmas-landing.webp"
          alt=""
          aria-hidden="true"
          decoding="async"
        />
        <div class="eoc-landing-scrim" aria-hidden="true"></div>
        <div class="eoc-landing-snow" aria-hidden="true">
          ${Array.from({ length: 18 }, (_, i) => `<span class="eoc-landing-flake" style="--i:${i}"></span>`).join('')}
        </div>

        <div class="eoc-landing-header">
          <p class="eoc-landing-eyebrow">Mistlewick Winter Adventure</p>
          <h1 class="eoc-landing-title">ECHOES OF CHRISTMAS</h1>
          <p class="eoc-landing-subtitle">Every echo tells a Christmas story.</p>
        </div>

        <div class="eoc-landing-footer">
          <button
            type="button"
            class="eoc-btn eoc-btn-primary eoc-landing-enter"
            data-action="enter-adventure"
          >
            ENTER THE ADVENTURE
          </button>
        </div>
      </section>
    `;
  }

  function buildTitleOverlay() {
    if (landingVisible) {
      hideWelcomeBubbleImmediately();
      return buildLandingOverlay();
    }

    const hasSave = Boolean(savedProgress);
    const campaignComplete = hasSave && isCampaignComplete(levels, savedProgress);
    const savedLvlNum = hasSave && !campaignComplete
      ? Math.max(1, Math.min(levels.length || 4, getContinueLevelIndex() + 1))
      : 1;
const greeting = isReturningVisitor
      ? 'Welcome back! Mistlewick’s Great Everlight is still dark — your echoes can help light it again.'
      : 'Mistlewick’s Great Everlight went dark tonight. Only your glowing echoes can help me light it again.';
    const bubbleText = santa.getFallbackDialogue({ type: 'title' }) || greeting;
    const musicOn = !muted && !musicMuted;

    if (!modalView) {
      startWelcomeBubbleOnce();
    } else {
      hideWelcomeBubbleImmediately();
    }
    const bubbleVisible = !modalView && (welcomeBubbleState === 'showing' || welcomeBubbleState === 'fading');
    const bubbleClasses = [
      'eoc-santa-welcome-bubble',
      bubbleVisible ? 'is-visible' : '',
      welcomeBubbleState === 'fading' ? 'is-fading' : '',
    ].filter(Boolean).join(' ');

    return `
      <section class="eoc-dashboard" aria-label="Echoes of Christmas home dashboard">
        <div class="eoc-dash-top">
          <div class="eoc-dash-proto">${buildProtoBadgeHtml(protoLabel, buildId, '', showProto)}</div>
          <button
            type="button"
            class="eoc-dash-music-btn ${musicOn ? 'is-on' : 'is-off'}"
            data-action="toggle-music"
            aria-pressed="${musicOn ? 'true' : 'false'}"
            aria-label="${musicOn ? 'Mute music' : 'Turn music on'}"
            title="${musicOn ? 'Mute music' : 'Turn music on'}"
          >
            ${musicOn ? ICONS.soundOn : ICONS.soundOff}
            <span>${musicOn ? 'Music On' : 'Music Off'}</span>
          </button>
        </div>

        <div class="${bubbleClasses}" data-role="santa-welcome-bubble" role="status" aria-live="polite" ${bubbleVisible ? '' : 'hidden'}>
          <span class="eoc-welcome-speaker">Santa</span>
          <p>${escapeHtml(bubbleText)}</p>
          <div class="eoc-welcome-controls" role="group" aria-label="Santa welcome audio">
            <button type="button" class="eoc-santa-btn" data-action="santa-welcome-replay" aria-label="Replay Santa welcome">Replay</button>
            <button type="button" class="eoc-santa-btn" data-action="santa-welcome-skip" aria-label="Skip Santa welcome voice">Skip</button>
          </div>
        </div>

        <div class="eoc-dash-panel">
          <div class="eoc-dash-emblem" aria-hidden="true">${ICONS.star}</div>
          <p class="eoc-eyebrow">Mistlewick Winter Adventure</p>
          <h1 class="eoc-title eoc-dash-title">Echoes of<br><span>Christmas</span></h1>
          <p class="eoc-dash-subtitle">Relight Mistlewick’s Great Everlight with your echoes</p>

          <div class="eoc-dash-santa-note" aria-label="Message from Santa">
            <div class="eoc-santa-avatar pose-idle">${ICONS.santa}</div>
            <div class="eoc-dash-santa-copy">
              <p data-role="dash-santa-note-text">${escapeHtml(greeting)}</p>
              <div class="eoc-dash-santa-controls">
                ${renderSourceBadgeMarkup(santaCardMeta, 'santa-dash-source')}
                ${renderVoiceStatusMarkup('santa-dash-voice-status')}
                <button type="button" class="eoc-santa-btn" data-action="santa-replay">Replay</button>
                <button type="button" class="eoc-santa-btn" data-action="santa-skip">Skip</button>
              </div>
            </div>
          </div>

          <div class="eoc-dash-buttons">
            ${campaignComplete
              ? `
                <div class="eoc-dash-campaign-status" role="status" aria-label="Campaign complete">
                  <p class="eoc-eyebrow">Campaign Complete</p>
                  <p class="eoc-dash-subtitle">All ${levels.length} levels are lit. The Great Everlight shines again.</p>
                </div>
                <button type="button" class="eoc-btn eoc-btn-primary eoc-dash-play" data-action="view-ending">
                  See Campaign Ending Again
                </button>
                <button type="button" class="eoc-btn eoc-btn-gold-outline" data-action="ask-restart-game">
                  New Game
                </button>
              `
              : hasSave
              ? `
                <button type="button" class="eoc-btn eoc-btn-primary eoc-dash-play" data-action="continue-game">
                  Continue — Level ${savedLvlNum}
                </button>
                <button type="button" class="eoc-btn eoc-btn-gold-outline" data-action="ask-restart-game">
                  New Game
                </button>
              `
              : `
                <button type="button" class="eoc-btn eoc-btn-primary eoc-dash-play" data-action="play-dashboard">
                  Play Game
                </button>
              `
            }
            <div class="eoc-dash-sub-grid">
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-action="open-levels">Select Level</button>
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-action="open-instructions">How to Play</button>
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm eoc-dash-settings-span" data-action="open-audio">Settings</button>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function getProgressSets() {
    const completed = new Set([
      ...(Array.isArray(savedProgress?.completedLevels) ? savedProgress.completedLevels : []),
      ...(Array.isArray(state.stats?.completedLevels) ? state.stats.completedLevels : []),
    ]);
    const extraUnlocked = Array.isArray(savedProgress?.unlockedLevelIds)
      ? savedProgress.unlockedLevelIds
      : [];
    const unlocked = new Set(computeUnlockedLevelIds(levels, [...completed], extraUnlocked));
    const bestTurns = {
      ...(savedProgress?.bestTurns || {}),
      ...(state.stats?.bestTurns || {}),
    };
    const bestStars = {
      ...(savedProgress?.bestStars || {}),
      ...(state.stats?.bestStars || {}),
    };
    for (const lvl of levels) {
      if (!lvl?.id) continue;
      if (completed.has(lvl.id) && Number.isFinite(bestTurns[lvl.id]) && lvl.parTurns) {
        const fromTurns = calculateStars(bestTurns[lvl.id], lvl.parTurns);
        if (fromTurns > (bestStars[lvl.id] ?? 0)) bestStars[lvl.id] = fromTurns;
      }
    }
    return { completed, unlocked, bestTurns, bestStars };
  }

  function renderStarRowHtml(stars, { showEmpty = true } = {}) {
    const count = Math.max(0, Math.min(3, Number(stars) || 0));
    return [1, 2, 3].map((slot) => {
      const filled = slot <= count;
      if (!filled && !showEmpty) return '';
      return `<span class="eoc-star ${filled ? 'is-earned' : 'is-empty'}" aria-hidden="true">${filled ? '★' : '☆'}</span>`;
    }).join('');
  }

  function renderPyramidTileHtml(lvl, idx, { completed, unlocked, bestTurns, bestStars }) {
    const levelNum = idx + 1;
    const paddedNum = String(levelNum).padStart(2, '0');
    const done = completed.has(lvl.id) || completed.has(idx);
    const isUnlocked = unlocked.has(lvl.id);
    const active = idx === state.levelIndex && state.screen !== 'title';
    const stars = done
      ? Math.max(1, Number(bestStars[lvl.id]) || (Number.isFinite(bestTurns[lvl.id]) ? calculateStars(bestTurns[lvl.id], lvl.parTurns) : 1))
      : 0;
    const chapterNum = lvl.chapterNumber || Math.ceil(levelNum / 5);
    const title = lvl.name || `Level ${levelNum}`;
    const best = Number.isFinite(bestTurns[lvl.id]) ? bestTurns[lvl.id] : null;
    const parTurns = Number.isFinite(lvl.parTurns) ? lvl.parTurns : null;
    const tipParts = [
      `Level ${paddedNum}: ${title}`,
      lvl.chapterTitle ? `Ch ${chapterNum}: ${lvl.chapterTitle}` : `Chapter ${chapterNum}`,
      lvl.difficulty || '',
      done ? `${stars}/3 stars` : (isUnlocked ? 'Available' : 'Locked'),
      best !== null ? `Best ${best}` : '',
      parTurns !== null ? `Par ${parTurns}` : '',
    ].filter(Boolean);

    return `
      <button
        type="button"
        class="eoc-pyramid-tile is-ch-${chapterNum} ${done ? 'is-complete' : ''} ${active ? 'is-current' : ''} ${!isUnlocked ? 'is-locked' : 'is-available'}"
        data-select-level="${idx}"
        title="${escapeHtml(tipParts.join(' · '))}"
        aria-label="${escapeHtml(tipParts.join(', '))}"
        ${isUnlocked ? '' : 'disabled aria-disabled="true"'}
      >
        <span class="eoc-pyramid-ch-tag" aria-hidden="true">C${chapterNum}</span>
        <span class="eoc-pyramid-num">${paddedNum}</span>
        <span class="eoc-pyramid-status" aria-hidden="true">
          ${!isUnlocked ? '🔒' : (done ? '<span class="eoc-pyramid-check">✓</span>' : '')}
        </span>
        <span class="eoc-pyramid-stars" aria-hidden="true">
          ${done ? renderStarRowHtml(stars, { showEmpty: true }) : ''}
        </span>
      </button>
    `;
  }

  function buildLevelSelectOverlay() {
    const sets = getProgressSets();
    const summary = getCampaignSummary(
      levels,
      {
        completedLevels: [...sets.completed],
        bestTurns: sets.bestTurns,
        bestStars: sets.bestStars,
      },
      chapters,
    );
    const rows = buildPyramidRows(levels);
    const rowsHtml = rows.map((row, rIdx) => `
      <div class="eoc-pyramid-row" data-pyramid-row="${rIdx + 1}" role="group" aria-label="Pyramid row ${rIdx + 1}">
        ${row.map(({ lvl, idx }) => renderPyramidTileHtml(lvl, idx, sets)).join('')}
      </div>
    `).join('');

    const legendHtml = chapters.length > 0
      ? `<div class="eoc-pyramid-legend" aria-label="Chapters">${chapters.map((ch, i) => `
          <span class="eoc-pyramid-legend-item is-ch-${ch.number ?? i + 1}">
            <strong>Ch ${ch.number ?? i + 1}:</strong> ${escapeHtml(ch.title)}
          </span>
        `).join('')}</div>`
      : '';

    return `
      <div class="eoc-backdrop" data-action="close-modal">
        <div class="eoc-dialog eoc-dialog-wide eoc-level-select-dialog" role="dialog" aria-modal="true" aria-labelledby="eoc-levels-heading">
          <div class="eoc-dialog-header">
            <div>
              <p class="eoc-kicker">Christmas Pyramid · ${summary.completedCount}/${summary.totalLevels} Lit</p>
              <h2 id="eoc-levels-heading">Select a Level</h2>
            </div>
            <div class="eoc-header-right">
              ${buildProtoBadgeHtml(protoLabel, buildId, 'eoc-proto-header', showProto)}
              <button type="button" class="eoc-icon-btn" data-action="close-modal" aria-label="Close level select">✕</button>
            </div>
          </div>

          <div class="eoc-campaign-summary" role="status" aria-label="Campaign summary">
            <div class="eoc-summary-chip">
              <span>Completed</span>
              <strong>${summary.completedCount}/${summary.totalLevels}</strong>
            </div>
            <div class="eoc-summary-chip">
              <span>Total Stars</span>
              <strong>★ ${summary.totalStars}/${summary.maxStars}</strong>
            </div>
            <div class="eoc-summary-chip is-wide">
              <span>Highest Achievement</span>
              <strong>${escapeHtml(summary.highestAchievement)}</strong>
            </div>
          </div>

          <div class="eoc-level-select-scroll">
            <div class="eoc-pyramid" role="region" aria-label="25-level Christmas Pyramid">${rowsHtml}</div>
            ${legendHtml}
          </div>
        </div>
      </div>
    `;
  }

  function buildInstructionsOverlay() {
    return `
      <div class="eoc-backdrop" data-action="close-modal">
        <div class="eoc-dialog eoc-dialog-wide" role="dialog" aria-modal="true" aria-labelledby="eoc-rules-heading">
          <div class="eoc-dialog-header">
            <div>
              <p class="eoc-kicker">Quick Guide</p>
              <h2 id="eoc-rules-heading">How to Play</h2>
            </div>
            <button type="button" class="eoc-icon-btn" data-action="close-modal" aria-label="Close how to play">✕</button>
          </div>

          <div class="eoc-rules-grid">
            <article class="eoc-rule-card">
              <div class="eoc-rule-icon">${ICONS.move}</div>
              <h3>Move</h3>
              <p>Use <kbd>WASD</kbd> or <kbd>Arrows</kbd> to walk one step at a time toward the Christmas tree.</p>
            </article>
            <article class="eoc-rule-card">
              <div class="eoc-rule-icon">${ICONS.wait}</div>
              <h3>Wait</h3>
              <p>Press <kbd>Space</kbd> to stay still for one turn while your echoes move.</p>
            </article>
            <article class="eoc-rule-card">
              <div class="eoc-rule-icon eoc-rule-cyan">${ICONS.bell}</div>
              <h3>Rewind</h3>
              <p>Press <kbd>R</kbd> to go back to the start. Your last walk stays behind as a glowing echo.</p>
            </article>
            <article class="eoc-rule-card">
              <div class="eoc-rule-icon eoc-rule-gold">${ICONS.plate}</div>
              <h3>Open Gates</h3>
              <p>Stand on a plate or light a lantern to open a gate. On a two-plate gate, hold both plates at once. Some levels also have bells to ring in order.</p>
            </article>
          </div>

          <div class="eoc-voice-note eoc-example-box">
            <p><strong>Simple example:</strong> Walk onto plate A to open a gate. Press <kbd>R</kbd> to rewind. Now your glowing echo walks to plate A and holds it open while you walk straight through to the Christmas tree!</p>
          </div>

          <div class="eoc-dialog-footer">
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="start-tutorial">Start Tour</button>
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="close-modal">Got It</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildPauseOverlay() {
    return `
      <div class="eoc-backdrop">
        <div class="eoc-dialog" role="dialog" aria-modal="true" aria-labelledby="eoc-pause-heading">
          <div class="eoc-dialog-header">
            <div>
              <p class="eoc-kicker">Game Paused</p>
              <h2 id="eoc-pause-heading">Paused</h2>
            </div>
            <button type="button" class="eoc-icon-btn" data-action="resume" aria-label="Resume game">✕</button>
          </div>
          <div class="eoc-menu-stack">
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="resume">Resume</button>
            ${buildAudioToggleRow()}
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="restart">Restart Level</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-levels">Select Level</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-audio">Settings</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-instructions">How to Play</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="start-tutorial">Replay Tour</button>
            <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-icon-inline" data-action="copy-report">
              ${ICONS.copy}
              <span>Copy Run Report</span>
            </button>
            ${buildCopyFeedbackMarkup()}
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="title">Dashboard</button>
          </div>
          <div class="eoc-card-footer-meta">
            ${buildProtoBadgeHtml(protoLabel, buildId, '', showProto)}
          </div>
        </div>
      </div>
    `;
  }

  function buildLevelCompleteOverlay() {
    const meta = levels[state.levelIndex] || {};
    const hasNext = state.levelIndex + 1 < levels.length;
    const nextMeta = hasNext ? (levels[state.levelIndex + 1] || null) : null;
    const isChapterEnd = Boolean(meta.chapterId) && (!nextMeta || nextMeta.chapterId !== meta.chapterId);
    const chapter = isChapterEnd ? chapters.find((ch) => ch.id === meta.chapterId) : null;
    const isChoir = (Array.isArray(state.melody) && state.melody.length > 0) || state.levelId === 'echo-choir';
    const echoes = Array.isArray(state.echoes) ? state.echoes.length : 0;
    const tier = state.treeTier ?? meta.treeTier ?? state.levelIndex + 1;
    const parTurns = state.parTurns ?? meta.parTurns ?? null;
    const earnedStars = calculateStars(state.turn ?? 0, parTurns);
    const starsHtml = earnedStars > 0
      ? `<div class="eoc-complete-stars" aria-label="Earned ${earnedStars} out of 3 stars">${renderStarRowHtml(earnedStars, { showEmpty: true })}</div>`
      : '';
    const summaryText = isChapterEnd && chapter?.completionMessage
      ? chapter.completionMessage
      : (isChoir
        ? 'The bells rang together and lit the tree.'
        : (hasNext ? 'The tree lights up a little more.' : 'You finished the last level.'));
    const rewardHtml = isChapterEnd && (chapter?.reward || meta.chapterReward)
      ? `<div class="eoc-chapter-reward" role="status"><strong>Chapter ${chapter?.number ?? meta.chapterNumber ?? ''} Complete!</strong><span>${escapeHtml(chapter?.reward || meta.chapterReward)}</span></div>`
      : '';
    return `
      <div class="eoc-backdrop eoc-backdrop-celebrate">
        <div class="eoc-dialog eoc-dialog-celebrate" role="dialog" aria-modal="true" aria-labelledby="eoc-complete-heading">
          <div class="eoc-celebrate-tree">${ICONS.treeMini(tier)}</div>
          <p class="eoc-kicker">${isChapterEnd ? `Chapter ${chapter?.number ?? meta.chapterNumber ?? ''} Complete` : (isChoir ? 'Melody Complete' : 'Level Complete')}</p>
          <h2 id="eoc-complete-heading">${escapeHtml(state.levelName || meta.name || `Level ${(state.levelIndex ?? 0) + 1}`)}</h2>
          ${starsHtml}
          <p class="eoc-dialog-copy">${escapeHtml(summaryText)}</p>
          ${rewardHtml}
          ${buildSantaInlineBox()}

          <div class="eoc-stat-row">
            <div class="eoc-stat-box"><span>Turns</span><strong>${state.turn ?? 0}</strong></div>
            ${parTurns !== null ? `<div class="eoc-stat-box"><span>Par</span><strong>${parTurns}</strong></div>` : ''}
            <div class="eoc-stat-box"><span>Echoes</span><strong>${echoes}</strong></div>
          </div>

          <div class="eoc-dialog-footer">
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="restart">Replay</button>
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="${hasNext ? 'next-level' : 'victory-continue'}">
              ${hasNext ? 'Next Level' : 'See Ending'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function buildFailedOverlay() {
    const meta = levels[state.levelIndex] || {};
    return `
      <div class="eoc-backdrop eoc-backdrop-celebrate">
        <div class="eoc-dialog eoc-dialog-celebrate" role="dialog" aria-modal="true" aria-labelledby="eoc-failed-heading">
          <p class="eoc-kicker">Out of Lives</p>
          <h2 id="eoc-failed-heading">${escapeHtml(state.levelName || meta.name || `Level ${(state.levelIndex ?? 0) + 1}`)}</h2>
          <p class="eoc-dialog-copy">The rolling ice balls knocked Santa back too many times. Try again with 5 fresh hearts!</p>
          <div class="eoc-dialog-footer">
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="restart">Retry Level</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-levels">Select Level</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="title">Dashboard</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildVictoryOverlay() {
    const totalTurns = state.stats?.totalTurns ?? state.turn ?? 0;
    const totalEchoes = state.stats?.totalEchoes ?? (Array.isArray(state.echoes) ? state.echoes.length : 0);
    const levelSummary = levels.length > 0
      ? `You finished all ${levels.length} ${levels.length === 1 ? 'level' : 'levels'} by working with your echoes.`
      : 'You lit the village tree by working with your echoes.';

    return `
      <section class="eoc-victory-screen" aria-label="Victory screen">
        <div class="eoc-victory-card">
          <div class="eoc-emblem is-victory" aria-hidden="true">${ICONS.star}</div>
          <p class="eoc-eyebrow">Every Light Shines</p>
          <h2 class="eoc-victory-quote">“No one lights the tree alone.”</h2>
          <p class="eoc-dialog-copy">${escapeHtml(levelSummary)}</p>
          ${buildSantaInlineBox()}

          <div class="eoc-stat-row">
            <div class="eoc-stat-box"><span>Total Turns</span><strong>${totalTurns}</strong></div>
            <div class="eoc-stat-box"><span>Echoes Used</span><strong>${totalEchoes}</strong></div>
          </div>

          <div class="eoc-title-secondary">
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="play">Play Again</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-levels">Select Level</button>
            <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-icon-inline" data-action="copy-report">
              ${ICONS.copy}
              <span>Copy Run Report</span>
            </button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="title">Dashboard</button>
          </div>

          ${buildCopyFeedbackMarkup()}

          <div class="eoc-card-footer-meta">
            ${buildProtoBadgeHtml(protoLabel, buildId, '', showProto)}
          </div>
        </div>
      </section>
    `;
  }

  function isEditableTarget(el) {
    if (!el || typeof el.closest !== 'function') return false;
    if (el.closest('input, textarea, select')) return true;
    return Boolean(
      el.closest('[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]'),
    );
  }

  function focusSantaChatInput() {
    const input = elOverlayHost.querySelector('[data-role="santa-chat-input"]');
    if (input && !input.disabled && typeof input.focus === 'function') {
      input.focus();
    }
    const log = elOverlayHost.querySelector('[data-role="santa-chat-log"]');
    if (log) {
      log.scrollTop = log.scrollHeight;
    }
  }

  const GUIDANCE_META = {
    normal: { label: 'Normal', desc: 'A small clue.' },
    extra: { label: 'Extra', desc: 'More detailed steps.' },
    beginner: { label: 'Beginner', desc: 'Learn one step at a time.' },
  };

  function buildSantaChatOverlay() {
    const hasSpeechInput = typeof window !== 'undefined'
      && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    const activeMeta = GUIDANCE_META[santaGuidanceMode] || GUIDANCE_META.normal;
    const msgsHtml = santaChatMessages.length === 0
      ? '<p class="eoc-chat-empty">Ask Santa anything about this puzzle — like “Why won’t the gate open?” or “What bell comes next?” Santa knows your current room, position, echoes, bells, gates, and earlier questions.</p>'
      : santaChatMessages.map((m) => {
          if (m.role === 'player') {
            return `
              <div class="eoc-chat-msg is-player">
                <div class="eoc-chat-msg-head"><strong>You</strong></div>
                <p>${escapeHtml(m.text)}</p>
              </div>
            `;
          }
          const meta = m.sourceMeta || buildSourceMeta(m.provider, m.isLiveAi);
          return `
            <div class="eoc-chat-msg is-santa">
              <div class="eoc-chat-msg-head">
                <strong>Santa${m.mode ? ` · ${escapeHtml(GUIDANCE_META[m.mode]?.label || m.mode)}` : ''}</strong>
                ${renderSourceBadgeMarkup(meta, 'santa-chat-source')}
              </div>
              <p>${escapeHtml(m.text)}</p>
            </div>
          `;
        }).join('');
    const pendingHtml = santaChatPending
      ? `<div class="eoc-chat-msg is-santa is-loading" role="status"><div class="eoc-chat-msg-head"><strong>Santa · ${escapeHtml(activeMeta.label)}</strong><span class="eoc-source-badge" data-source="script">Checking your puzzle…</span></div><p>Thinking...</p></div>`
      : '';
    const suggestionHtml = santaSuggestedMode && santaSuggestedMode !== santaGuidanceMode
      ? `
        <div class="eoc-mode-suggest" role="note">
          <span>Want a little more help?</span>
          <button type="button" class="eoc-santa-btn is-active" data-guidance-mode="${escapeHtml(santaSuggestedMode)}">
            Switch to ${escapeHtml(GUIDANCE_META[santaSuggestedMode]?.label || santaSuggestedMode)}
          </button>
        </div>
      `
      : '';

    return `
      <div class="eoc-backdrop" data-action="close-santa-chat">
        <div class="eoc-dialog eoc-dialog-wide eoc-santa-chat-dialog" role="dialog" aria-modal="true" aria-labelledby="eoc-chat-heading">
          <div class="eoc-dialog-header">
            <div>
              <p class="eoc-kicker">Santa Companion · Mode: ${escapeHtml(activeMeta.label)}</p>
              <h2 id="eoc-chat-heading">Ask Santa</h2>
            </div>
            <button type="button" class="eoc-icon-btn" data-action="close-santa-chat" aria-label="Close Ask Santa">✕</button>
          </div>

          <div class="eoc-guidance-grid" role="group" aria-label="Hint guidance level">
            ${['normal', 'extra', 'beginner'].map((mode) => {
              const info = GUIDANCE_META[mode];
              const isSelected = santaGuidanceMode === mode;
              return `
                <button type="button" class="eoc-mode-card ${isSelected ? 'is-active' : ''}" data-guidance-mode="${mode}" aria-pressed="${isSelected ? 'true' : 'false'}">
                  <span class="eoc-mode-title">${escapeHtml(info.label)}</span>
                  <span class="eoc-mode-desc">${escapeHtml(info.desc)}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div class="eoc-chat-voice-bar" aria-label="Santa voice controls">
            ${renderVoiceStatusMarkup('santa-chat-voice-status')}
            <div class="eoc-chat-voice-actions">
              <button type="button" class="eoc-santa-btn" data-action="santa-replay">Replay voice</button>
              <button type="button" class="eoc-santa-btn" data-action="santa-skip">Skip voice</button>
              <button type="button" class="eoc-santa-btn" data-action="santa-voice" data-voice-label="santa" aria-pressed="${!santa.isVoiceMuted() ? 'true' : 'false'}">Santa Voice: ${!santa.isVoiceMuted() ? 'On' : 'Off'}</button>
            </div>
          </div>

          ${suggestionHtml}

          <div class="eoc-chat-log" data-role="santa-chat-log" aria-live="polite">${msgsHtml}${pendingHtml}</div>

          <form class="eoc-chat-form" data-role="santa-chat-form">
            <textarea
              name="question"
              data-role="santa-chat-input"
              rows="1"
              maxlength="320"
              placeholder="${santaChatPending ? 'Santa is thinking...' : 'Ask Santa a question...'}"
              aria-label="Question for Santa"
              ${santaChatPending ? 'disabled' : ''}
            ></textarea>
            ${hasSpeechInput ? `
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm ${santaMicActive ? 'is-on' : ''}" data-action="santa-mic" aria-pressed="${santaMicActive ? 'true' : 'false'}" title="Ask with your microphone">
                ${santaMicActive ? 'Stop Mic' : 'Mic'}
              </button>
            ` : ''}
            <button type="submit" class="eoc-btn eoc-btn-primary eoc-btn-sm" ${santaChatPending ? 'disabled' : ''}>
              ${santaChatPending ? 'Thinking...' : 'Ask'}
            </button>
          </form>
        </div>
      </div>
    `;
  }

  function buildProgressForBackend() {
    const platesActive = {};
    for (const p of state.plates || []) platesActive[p.id] = Boolean(p.active);
    const switchesLatched = {};
    for (const sw of state.switches || []) switchesLatched[sw.id] = Boolean(sw.latched);
    const gatesOpen = {};
    for (const g of state.gates || []) gatesOpen[g.id] = Boolean(g.open);
    const timeSpentSeconds = Math.max(0, Math.floor((Date.now() - trackedLevelStartMs) / 1000));
    return {
      turn: Number(state.turn ?? 0),
      echo_count: Array.isArray(state.echoes) ? state.echoes.length : 0,
      melody_progress: Number(state.melodyProgress ?? 0),
      attempts: trackedAttempts,
      rewinds: trackedRewinds,
      mistakes: trackedMistakes,
      time_spent_seconds: timeSpentSeconds,
      gates_open: gatesOpen,
      plates_active: platesActive,
      switches_latched: switchesLatched,
      player_position: state.player ? { x: state.player.x, y: state.player.y } : null,
      recent_moves: trackedRecentMoves.slice(-10),
      recent_mistakes: trackedRecentMistakes.slice(-5),
    };
  }

  async function submitSantaQuestion(rawQuestion) {
    const question = String(rawQuestion || '').trim();
    if (!question || santaChatPending) return;
    const activeMode = santaGuidanceMode;
    const priorQuestions = santaChatMessages
      .filter((m) => m.role === 'player')
      .map((m) => m.text)
      .slice(-6);
    santaChatMessages.push({ role: 'player', text: question });
    santaChatPending = true;
    renderOverlay();

    const levelId = state.levelId || levels[state.levelIndex ?? 0]?.id || 'first-echo';
    const levelMeta = levels[state.levelIndex ?? 0] || {};
    const progress = buildProgressForBackend();
    const res = await backend.askSanta({
      levelId,
      question,
      guidanceMode: activeMode,
      progress,
    });

    let replyText = '';
    let sourceMeta = null;
    let mood = 'warm';
    if (res.ok && res.data?.text) {
      replyText = res.data.text;
      sourceMeta = buildSourceMeta(
        res.data.provider,
        typeof res.data.is_live_ai === 'boolean' ? res.data.is_live_ai : undefined,
      );
      mood = res.data.mood || 'warm';
      santaSuggestedMode = res.data.suggested_mode && res.data.suggested_mode !== activeMode
        ? res.data.suggested_mode
        : null;
    } else {
      replyText = buildSavedAskReply({
        question,
        mode: activeMode,
        levelId,
        levelIndex: state.levelIndex ?? 0,
        levelName: state.levelName || levelMeta.name || '',
        objective: state.objective || levelMeta.objective || levelMeta.idea || '',
        hint: levelMeta.hint || state.hint || '',
        santaIntro: levelMeta.santaIntro || '',
        challenge: levelMeta.challenge || '',
        melody: Array.isArray(state.melody) ? state.melody : [],
        melodyProgress: Number(state.melodyProgress ?? 0),
        echoCount: Array.isArray(state.echoes) ? state.echoes.length : 0,
        minEchoes: state.minEchoes ?? levelMeta.minEchoes ?? 1,
        playerPosition: state.player || null,
        gates: state.gates || [],
        plates: state.plates || [],
        switches: state.switches || [],
        mistakes: trackedMistakes,
        priorQuestions,
      });
      sourceMeta = buildSourceMeta('script-fallback', false);
      santaSuggestedMode = null;
      mood = activeMode === 'beginner' ? 'warm' : 'encouraging';
    }

    const replyIndex = santaChatMessages.filter((m) => m.role === 'santa').length + 1;
    santaChatMessages.push({
      role: 'santa',
      text: replyText,
      mode: activeMode,
      provider: sourceMeta.provider,
      isLiveAi: sourceMeta.isLiveAi,
      sourceMeta,
      mood,
    });
    santaChatPending = false;
    // Cancel any pending scene line so it cannot overwrite this answer.
    santaLineToken += 1;
    santaCardMeta = sourceMeta;
    santaText = replyText;
    santaVisible = true;
    const pose = mood === 'celebrating' ? 'happy' : 'talking';
    setSantaPose(pose, 3200);
    applySantaAvatarPose(getSantaPose());
    renderHud();
    renderOverlay();
    if (santaChatOpen) {
      focusSantaChatInput();
    }
    if (!muted && !santa.isVoiceMuted()) {
      santa.speak(replyText, `ask:${levelId}:${activeMode}:${replyIndex}`, { force: true, mood });
    } else {
      updateVoiceStatusDom();
    }
  }

  function stopMicRecognition() {
    santaMicActive = false;
    if (activeRecognition) {
      try { activeRecognition.stop(); } catch { /* ignore */ }
      activeRecognition = null;
    }
  }

  function toggleMicRecognition() {
    if (santaMicActive) {
      stopMicRecognition();
      renderOverlay();
      return;
    }
    const Rec = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    if (!Rec) return;
    try {
      const rec = new Rec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      activeRecognition = rec;
      santaMicActive = true;
      renderOverlay();
      rec.onresult = (event) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        stopMicRecognition();
        if (transcript) void submitSantaQuestion(transcript);
        else renderOverlay();
      };
      rec.onerror = () => {
        stopMicRecognition();
        renderOverlay();
      };
      rec.onend = () => {
        santaMicActive = false;
        activeRecognition = null;
        if (santaChatOpen) renderOverlay();
      };
      rec.start();
    } catch {
      stopMicRecognition();
      renderOverlay();
    }
  }

  function renderOverlay() {
    let html = '';
    if (santaChatOpen) {
      html = buildSantaChatOverlay();
    } else if (modalView === 'levelSelect') {
      html = buildLevelSelectOverlay();
    } else if (modalView === 'instructions') {
      html = buildInstructionsOverlay();
    } else if (modalView === 'audio') {
      html = buildAudioSettingsOverlay();
    } else if (modalView === 'confirmRestart') {
      html = buildConfirmRestartOverlay();
    } else if (modalView === 'playChoice') {
      html = buildPlayChoiceOverlay();
    } else if (modalView === 'campaignEnding') {
      html = buildVictoryOverlay();
    } else if (state.screen === 'title') {
      html = buildTitleOverlay();
    } else if (state.screen === 'paused') {
      html = buildPauseOverlay();
    } else if (state.screen === 'levelComplete') {
      html = buildLevelCompleteOverlay();
    } else if (state.screen === 'failed') {
      html = buildFailedOverlay();
    } else if (state.screen === 'victory') {
      html = buildVictoryOverlay();
    }
    elOverlayHost.innerHTML = html;
    getActiveAudio()?.syncState?.(
      modalView === 'levelSelect' ? { ...state, screen: 'levelSelect' } : state
    );
  }

  function updateState(nextState) {
    if (!nextState || typeof nextState !== 'object') return;
    const prevScreen = state.screen;
    const prevLevel = state.levelIndex;
    const prevLevelId = state.levelId || levels[prevLevel ?? 0]?.id || '';
    const prevState = state;
    const prevMelody = Array.isArray(prevState.melody) ? prevState.melody : [];
    const prevProg = Number.isInteger(prevState.melodyProgress) ? prevState.melodyProgress : 0;
    const prevTurn = Number(prevState.turn ?? 0);
    const prevPosKeySaved = prevState.player ? `${prevState.player.x},${prevState.player.y}` : '';
    const prevEchoCount = Array.isArray(prevState.echoes) ? prevState.echoes.length : 0;
    const prevSwitchesLitIds = new Set(
      (Array.isArray(prevState.switches) ? prevState.switches : [])
        .filter((sw) => sw && sw.latched)
        .map((sw) => sw.id),
    );
    const prevGates = Array.isArray(prevState.gates) ? prevState.gates : [];
    const prevAllGatesOpen = prevGates.length > 0 && prevGates.every((g) => g && g.open);

    state = { ...state, ...nextState };

    const nextLevelId = state.levelId || levels[state.levelIndex ?? 0]?.id || 'first-echo';
    const levelChanged = prevLevel !== state.levelIndex
      || (Boolean(prevLevelId) && prevLevelId !== nextLevelId);
    const nextMelody = Array.isArray(state.melody) ? state.melody : [];
    const nextProg = Number.isInteger(state.melodyProgress) ? state.melodyProgress : 0;
    const nextTurn = Number(state.turn ?? 0);
    const curEchoCount = Array.isArray(state.echoes) ? state.echoes.length : 0;
    const gates = Array.isArray(state.gates) ? state.gates : [];
    const switches = Array.isArray(state.switches) ? state.switches : [];
    const curSwitchesLitIds = new Set(
      switches.filter((sw) => sw && sw.latched).map((sw) => sw.id),
    );
    const allGatesOpen = gates.length > 0 && gates.every((g) => g && g.open);
    const curPosKey = state.player ? `${state.player.x},${state.player.y}` : '';

    const action = state.lastAction && typeof state.lastAction === 'object' ? state.lastAction : null;
    const isNewAction = Boolean(action && Number.isFinite(action.seq) && action.seq > lastProcessedActionSeq);
    if (isNewAction) lastProcessedActionSeq = action.seq;

    const startsLevel = levelChanged || (isNewAction && action.type === 'levelStart');
    if (startsLevel) {
      levelBriefDismissed = false;
      lastBriefKey = '';
      melodyResetNotice = '';
      trackedRecentMoves = [];
      trackedRecentMistakes = [];
      trackedAttempts = 1;
      trackedRewinds = 0;
      trackedMistakes = 0;
      trackedLevelStartMs = Date.now();
      lastPlayerPosKey = curPosKey;
      santaSuggestedMode = null;
      lastBlockedReactionAt = 0;
      santaLineToken += 1;
      santaVisible = false;
      santaText = '';
      if (melodyResetTimer) {
        window.clearTimeout(melodyResetTimer);
        melodyResetTimer = null;
      }
      if (isNewAction && action.type === 'levelStart') {
        lastSantaLevelIntro = -1;
      }
    } else if (isNewAction && (action.type === 'rewind' || action.type === 'restart')) {
      melodyResetNotice = '';
      santaLineToken += 1;
      santaVisible = false;
      santaText = '';
      if (action.type === 'restart') {
        trackedRecentMoves = [];
        lastPlayerPosKey = curPosKey;
        trackedAttempts += prevTurn > 0 ? 1 : 0;
      }
    } else if (isNewAction && action.type === 'title') {
      santaLineToken += 1;
      santaVisible = false;
      santaText = '';
      santaHasSpokenTitle = false;
      santa.stopSpeaking?.();
      welcomeBubbleDone = false;
      welcomeBubbleState = 'hidden';
    }

    const actionEvents = isNewAction && action.type === 'action' && Array.isArray(action.events)
      ? action.events.filter((ev) => ev && typeof ev === 'object')
      : null;
    const playerBlocks = actionEvents
      ? actionEvents.filter((ev) => ev.type === 'blocked' && (ev.actor === 0 || ev.actor === undefined))
      : [];
    const bellEvents = actionEvents ? actionEvents.filter((ev) => ev.type === 'bellRung') : [];

    let playerWrongBell = null;

    if (!startsLevel) {
      // Rewind / attempt counters (turn reset back to 0).
      if (nextTurn === 0 && prevTurn > 0 && !(isNewAction && action.type === 'restart')) {
        trackedRewinds += 1;
        trackedAttempts += 1;
      }

      // Recent moves and blocked-move mistakes from action telemetry.
      if (isNewAction && action.type === 'action') {
        if (nextTurn > prevTurn) {
          if (playerBlocks.length > 0) {
            const gateId = playerBlocks[0].gateId;
            trackedRecentMoves.push(gateId ? `blocked at gate ${gateId}` : 'blocked by a wall');
          } else if (curPosKey && curPosKey !== prevPosKeySaved) {
            trackedRecentMoves.push(`(${state.player.x}, ${state.player.y})`);
          } else {
            trackedRecentMoves.push('wait');
          }
          if (trackedRecentMoves.length > 20) trackedRecentMoves = trackedRecentMoves.slice(-20);
        }
        if (playerBlocks.length > 0) {
          const gateId = playerBlocks[0].gateId;
          trackedMistakes += 1;
          trackedRecentMistakes.push(gateId ? `blocked at gate ${gateId}` : 'blocked by a wall');
          if (trackedRecentMistakes.length > 10) trackedRecentMistakes = trackedRecentMistakes.slice(-10);
        }
      } else if (!isNewAction && nextTurn > prevTurn) {
        // Fallback for callers that feed state snapshots without action telemetry.
        if (curPosKey && curPosKey !== prevPosKeySaved) {
          trackedRecentMoves.push(`(${state.player.x}, ${state.player.y})`);
        } else {
          trackedRecentMoves.push('wait');
        }
        if (trackedRecentMoves.length > 20) trackedRecentMoves = trackedRecentMoves.slice(-20);
      }
      lastPlayerPosKey = curPosKey;

      // Melody bookkeeping. Only an actual drop in melody progress counts as a
      // wrong bell, and only bells rung by the player (actor 0) count as a mistake.
      // Walking over G/E at progress 0 or echo bells never scold the player.
      if (nextMelody.length > 0) {
        if (bellEvents.length > 0) {
          let running = prevProg;
          for (const ev of bellEvents) {
            const beforeEvent = running;
            const expected = nextMelody[beforeEvent];
            let computedAfter = beforeEvent;
            if (beforeEvent < nextMelody.length) {
              if (ev.note === expected) computedAfter = beforeEvent + 1;
              else if (ev.note === nextMelody[0]) computedAfter = 1;
              else computedAfter = 0;
            }
            const after = Number.isInteger(ev.progress) ? ev.progress : computedAfter;
            if ((ev.actor === 0 || ev.actor === undefined)
              && beforeEvent > 0
              && after < beforeEvent) {
              playerWrongBell = { note: ev.note, resetTo: after };
            }
            running = after;
          }
        } else if (nextProg < prevProg && prevProg > 0 && nextTurn > prevTurn) {
          // Telemetry without bell event details (or snapshot-only callers).
          playerWrongBell = {
            note: nextProg === 1 ? nextMelody[0] : '',
            resetTo: nextProg,
          };
        }

        if (nextTurn === 0) {
          melodyResetNotice = '';
        } else if (playerWrongBell) {
          trackedMistakes += 1;
          trackedRecentMistakes.push(
            playerWrongBell.note
              ? `rang ${playerWrongBell.note} out of order`
              : 'wrong melody bell order',
          );
          if (trackedRecentMistakes.length > 10) trackedRecentMistakes = trackedRecentMistakes.slice(-10);
          melodyResetNotice = playerWrongBell.note === nextMelody[0] || nextProg === 1
            ? `Restarted on ${nextMelody[0]}.`
            : `Tune reset — play ${nextMelody[0]} first.`;
          if (melodyResetTimer) window.clearTimeout(melodyResetTimer);
          melodyResetTimer = window.setTimeout(() => {
            melodyResetNotice = '';
            renderHud();
          }, 2600);
        } else if (nextProg < prevProg && nextTurn > prevTurn) {
          // An echo's bell reset the tune: show the notice honestly without
          // counting a player mistake or scolding the player.
          melodyResetNotice = nextProg === 1
            ? `Restarted on ${nextMelody[0]}.`
            : `Tune reset — play ${nextMelody[0]} first.`;
          if (melodyResetTimer) window.clearTimeout(melodyResetTimer);
          melodyResetTimer = window.setTimeout(() => {
            melodyResetNotice = '';
            renderHud();
          }, 2600);
        } else if (nextProg > prevProg) {
          melodyResetNotice = '';
        }
      }
      lastMelodyProgress = nextProg;
    }

    // Pick at most one Santa reaction for this update, by priority.
    let reaction = null;
    if (state.screen === 'playing' && !startsLevel) {
      const newlyAllGatesOpen = allGatesOpen && !prevAllGatesOpen;
      const newlyLitLantern = [...curSwitchesLitIds].some((id) => !prevSwitchesLitIds.has(id));
      const newEchoAdded = curEchoCount > prevEchoCount;
      const melodyAdvanced = nextMelody.length > 0 && nextTurn > prevTurn && nextProg > prevProg;
      if (playerWrongBell) {
        const isResetC = playerWrongBell.note === nextMelody[0];
        reaction = {
          tag: isResetC ? 'progressMelodyResetC' : 'progressMelodyReset',
          pose: 'talking',
          poseDurationMs: 4200,
          mood: 'encouraging',
        };
      } else if (newlyAllGatesOpen) {
        reaction = { tag: 'progressGate', pose: 'dancing', poseDurationMs: 3400, mood: 'happy' };
      } else if (newlyLitLantern) {
        reaction = { tag: 'progressLantern', pose: 'happy', poseDurationMs: 2800, mood: 'happy' };
      } else if (melodyAdvanced && nextProg < nextMelody.length) {
        reaction = {
          tag: nextProg === 1 ? 'progressMelody1' : 'progressMelody2',
          pose: 'happy',
          poseDurationMs: 2800,
          mood: 'happy',
        };
      } else if (newEchoAdded) {
        reaction = { tag: 'progressEcho', pose: 'happy', poseDurationMs: 2800, mood: 'happy' };
      } else if (playerBlocks.length > 0 && Date.now() - lastBlockedReactionAt > 7000) {
        lastBlockedReactionAt = Date.now();
        reaction = { tag: 'progressBlocked', pose: 'talking', poseDurationMs: 3600, mood: 'encouraging' };
      }
    }

    // Smart non-spammy Santa triggers: one line per screen change or milestone.
const openingCue = getSantaOpeningCue({
      screen: state.screen,
      prevScreen,
      levelIndex: state.levelIndex,
      spokenTitle: santaHasSpokenTitle,
      lastIntroLevel: lastSantaLevelIntro,
    });
    if (openingCue === 'title') {
      santaHasSpokenTitle = true;
      showSantaLine(
        { type: 'title' },
        {
          autoSpeak: true,
          pose: 'talking',
          poseDurationMs: 4200,
          force: true,
          scriptOnly: true,
        },
      );
    } else if (openingCue === 'intro') {
      // Cancel any pending dashboard welcome before the level intro begins.
      hideWelcomeBubbleImmediately();
      santaLineToken += 1;
      santa.stopSpeaking?.();
      lastSantaLevelIntro = state.levelIndex;
      showSantaLine(
        { type: 'intro' },
        { autoSpeak: true, pose: 'pointing', poseDurationMs: 3800, scriptOnly: true },
      );
    } else if (state.screen === 'levelComplete' && prevScreen !== 'levelComplete') {
      santaHasSpokenTitle = false;
      const isMelodyDone = nextMelody.length > 0 || state.levelId === 'echo-choir';
      showSantaLine(
        { type: 'victory' },
        {
          autoSpeak: true,
          pose: 'dancing',
          poseDurationMs: isMelodyDone ? 6000 : 4200,
          mood: 'celebrating',
        },
      );
    } else if (state.screen === 'victory' && prevScreen !== 'victory') {
      showSantaLine(
        { type: 'campaignVictory' },
        { autoSpeak: true, pose: 'victoryDance', poseDurationMs: 0, mood: 'celebrating' },
      );
    } else if (state.screen === 'playing' && reaction) {
      showSantaLine(
        { type: 'encouragement', progressTag: reaction.tag },
        {
          autoSpeak: true,
          pose: reaction.pose,
          poseDurationMs: reaction.poseDurationMs,
          mood: reaction.mood,
        },
      );
    }

    // Persist lightweight campaign progress so Dashboard Continue & unlocks survive reload.
    if (state.screen === 'playing' || state.screen === 'levelComplete' || state.screen === 'victory') {
      const currentMeta = levels[state.levelIndex ?? 0] || {};
      const mergedCompleted = [...new Set([
        ...(Array.isArray(savedProgress?.completedLevels) ? savedProgress.completedLevels : []),
        ...(Array.isArray(state.stats?.completedLevels) ? state.stats.completedLevels : []),
      ])];
      const mergedBestTurns = {
        ...(savedProgress?.bestTurns || {}),
        ...(state.stats?.bestTurns || {}),
      };
      const mergedBestStars = {
        ...(savedProgress?.bestStars || {}),
        ...(state.stats?.bestStars || {}),
      };
      if (state.screen === 'levelComplete' && currentMeta.id && Number(state.turn ?? 0) > 0) {
        const t = Number(state.turn);
        if (!Number.isFinite(mergedBestTurns[currentMeta.id]) || t < mergedBestTurns[currentMeta.id]) {
          mergedBestTurns[currentMeta.id] = t;
        }
        const earned = calculateStars(t, currentMeta.parTurns ?? state.parTurns);
        if (earned > (mergedBestStars[currentMeta.id] ?? 0)) {
          mergedBestStars[currentMeta.id] = earned;
        }
        if (!mergedCompleted.includes(currentMeta.id)) mergedCompleted.push(currentMeta.id);
      }
      const nextUnlocked = computeUnlockedLevelIds(
        levels,
        mergedCompleted,
        [...(savedProgress?.unlockedLevelIds || []), currentMeta.id].filter(Boolean),
      );
      const nextSave = {
        version: 2,
        levelId: state.levelId || currentMeta.id || '',
        levelIndex: state.levelIndex ?? 0,
        completedLevels: mergedCompleted,
        unlockedLevelIds: nextUnlocked,
        bestTurns: mergedBestTurns,
        bestStars: mergedBestStars,
        turn: Number(state.turn ?? 0),
        echoCount: Array.isArray(state.echoes) ? state.echoes.length : 0,
        levelName: state.levelName || currentMeta.name || '',
      };
      savedProgress = nextSave;
      saveProgressData(nextSave);
    }

    const overlayChanged = prevScreen !== state.screen || lastModalView !== modalView;
    if (overlayChanged) {
      clearCopyFeedback();
    }
    lastModalView = modalView;

    // Keep the active Web Audio soundtrack synced with screen, echo count & melody progress.
    getActiveAudio()?.syncState?.(state);

    renderHud();
    if (overlayChanged) {
      renderOverlay();
      if (state.screen === 'playing' && prevScreen === 'title' && !loadTutorialSeen() && options.autoStartTutorial !== false) {
        window.setTimeout(() => {
          if (state.screen === 'playing' && !modalView) startTutorial();
        }, 550);
      }
    }
  }

  /**
   * Optional first-time guided tour.
   * Uses `driver.js` if provided, otherwise uses a built-in spotlight tour.
   */
  function startTutorial() {
    stopTutorial();
    const tutorialLevelId = state.levelId || levels[state.levelIndex ?? 0]?.id || 'first-echo';
    const tutorialMeta = levels[state.levelIndex ?? 0] || {};
    const tutorialName = state.levelName || tutorialMeta.name || '';
    const tutorialBrief = getLevelBrief(tutorialLevelId, {
      levelName: tutorialName,
      objective: state.objective || tutorialMeta.objective || tutorialMeta.idea || '',
      hint: tutorialMeta.hint || state.hint || '',
      santaIntro: tutorialMeta.santaIntro || '',
      challenge: tutorialMeta.challenge || '',
      melody: Array.isArray(state.melody) ? state.melody : [],
    });
    const steps = buildTutorialSteps(
      tutorialLevelId,
      { ...state, levelName: tutorialName || state.levelName || '' },
      tutorialBrief,
    );
    saveTutorialSeen();

    if (typeof driverFactory === 'function') {
      try {
        const d = driverFactory({
          showProgress: true,
          allowClose: true,
          overlayOpacity: 0.62,
          stagePadding: 8,
          steps,
          onDestroyed: () => {
            activeTutorialCleanup = null;
            callbacks.onTutorialComplete();
          },
        });
        d.drive();
        activeTutorialCleanup = () => {
          try { d.destroy(); } catch { /* noop */ }
        };
        return;
      } catch {
        // Fall through to built-in spotlight coachmarks.
      }
    }

    // Built-in skippable spotlight coachmark fallback
    let idx = 0;
    const drawStep = () => {
      const step = steps[idx];
      if (!step) {
        stopTutorial();
        callbacks.onTutorialComplete();
        return;
      }

      const targetEl = root.querySelector(step.element);
      root.querySelectorAll('.is-tut-highlight').forEach((n) => n.classList.remove('is-tut-highlight'));
      if (targetEl) targetEl.classList.add('is-tut-highlight');

      const rect = targetEl?.getBoundingClientRect();
      const cardWidth = Math.min(340, window.innerWidth - 32);
      let top = window.innerHeight * 0.5 - 90;
      let left = window.innerWidth * 0.5 - cardWidth / 2;

      if (rect && rect.width > 0 && rect.height > 0) {
        left = Math.max(16, Math.min(window.innerWidth - cardWidth - 16, rect.left + rect.width / 2 - cardWidth / 2));
        if (rect.top > window.innerHeight * 0.52) {
          top = Math.max(16, rect.top - 178);
        } else {
          top = Math.min(window.innerHeight - 190, rect.bottom + 18);
        }
      }

      elTutorialHost.innerHTML = `
        <div class="eoc-tut-scrim" data-tut-action="skip"></div>
        <div class="eoc-tut-card" role="dialog" aria-label="${escapeHtml(step.popover.title)}" style="top:${Math.round(top)}px;left:${Math.round(left)}px;width:${Math.round(cardWidth)}px;">
          <div class="eoc-tut-meta">
            <span>Tip ${idx + 1} of ${steps.length}</span>
            <button type="button" class="eoc-tut-skip" data-tut-action="skip">Skip</button>
          </div>
          <h3>${escapeHtml(step.popover.title)}</h3>
          <p>${escapeHtml(step.popover.description)}</p>
          <div class="eoc-tut-actions">
            ${idx > 0 ? '<button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-tut-action="prev">Back</button>' : '<span></span>'}
            <button type="button" class="eoc-btn eoc-btn-primary eoc-btn-sm" data-tut-action="next">${idx === steps.length - 1 ? 'Done' : 'Next'}</button>
          </div>
        </div>
      `;
    };

    const onTutClick = (e) => {
      const btn = e.target.closest('[data-tut-action]');
      if (!btn) return;
      const act = btn.getAttribute('data-tut-action');
      if (act === 'skip') {
        stopTutorial();
        callbacks.onTutorialComplete();
      } else if (act === 'next') {
        idx++;
        drawStep();
      } else if (act === 'prev') {
        idx = Math.max(0, idx - 1);
        drawStep();
      }
    };

    const onTutKey = (e) => {
      if (e.key === 'Escape') {
        stopTutorial();
        callbacks.onTutorialComplete();
      }
    };

    elTutorialHost.addEventListener('click', onTutClick);
    window.addEventListener('keydown', onTutKey);
    activeTutorialCleanup = () => {
      elTutorialHost.removeEventListener('click', onTutClick);
      window.removeEventListener('keydown', onTutKey);
      root.querySelectorAll('.is-tut-highlight').forEach((n) => n.classList.remove('is-tut-highlight'));
      elTutorialHost.innerHTML = '';
    };
    drawStep();
  }

  function stopTutorial() {
    if (activeTutorialCleanup) {
      activeTutorialCleanup();
      activeTutorialCleanup = null;
    }
  }

  function flashKeyIndicator(keyName) {
    const el = root.querySelector(`[data-key="${keyName}"]`);
    if (!el) return;
    el.classList.add('is-pressed');
    const prevTimer = keyHighlightTimers.get(keyName);
    if (prevTimer) window.clearTimeout(prevTimer);
    const nextTimer = window.setTimeout(() => {
      el.classList.remove('is-pressed');
      keyHighlightTimers.delete(keyName);
    }, 180);
    keyHighlightTimers.set(keyName, nextTimer);
  }

  // Delegated click handler
  const onClick = (e) => {
    const dirBtn = e.target.closest('[data-dir]');
    if (dirBtn) {
      callbacks.onUiSound('uiClick');
      callbacks.onMoveInput(dirBtn.getAttribute('data-dir'));
      return;
    }

    const chapterBtn = e.target.closest('[data-toggle-chapter]');
    if (chapterBtn) {
      const targetId = chapterBtn.getAttribute('data-toggle-chapter') || '';
      const currentLevel = levels[state.levelIndex] || levels[savedProgress?.levelIndex ?? 0] || levels[0];
      const fallbackId = currentLevel?.chapterId || chapters[0]?.id || '';
      const activeId = expandedChapterId === '__none__' ? '' : (expandedChapterId || fallbackId);
      expandedChapterId = activeId === targetId ? '__none__' : targetId;
      callbacks.onUiSound('uiClick');
      renderOverlay();
      return;
    }

    const levelBtn = e.target.closest('[data-select-level]');
    if (levelBtn) {
      if (levelBtn.disabled || levelBtn.getAttribute('aria-disabled') === 'true') return;
      const idx = Number(levelBtn.getAttribute('data-select-level'));
      const targetLvl = levels[idx];
      if (targetLvl?.id) {
        const { unlocked } = getProgressSets();
        if (!unlocked.has(targetLvl.id)) return;
      }
      modalView = null;
      lastModalView = null;
      clearCopyFeedback();
      cancelPendingDashboardSpeech();
      callbacks.onUiSound('uiClick');
      renderHud();
      renderOverlay();
      callbacks.onSelectLevel(idx);
      return;
    }

    const testBtn = e.target.closest('[data-test-sound]');
    if (testBtn) {
      const id = testBtn.getAttribute('data-test-sound');
      const active = getActiveAudio();
      active?.unlock?.();
      if (id === 'bell-c') active?.play?.('bell', { note: 'C', actor: 0 });
      else if (id === 'bell-g') active?.play?.('bell', { note: 'G', actor: 0 });
      else if (id === 'bell-e') active?.play?.('bell', { note: 'E', actor: 0 });
      else if (id === 'gate') active?.play?.('gateOpen');
      else if (id === 'lantern') active?.play?.('lanternOn');
      else if (id === 'rewind') active?.play?.('rewind');
      else if (id === 'victory') active?.play?.('victory');
      else if (id === 'santa') {
        // Play the real local "Ho ho ho!" recording when available; otherwise
        // the server voice speaks the same short line. Never attach the long
        // intro text to the short ho-ho-ho clip key.
        if (typeof santa.playLaugh === 'function') santa.playLaugh();
        else santa.speak('Ho ho ho!', 'greeting:ho-ho-ho', { force: true, mood: 'happy' });
      }
      return;
    }

    const guidanceBtn = e.target.closest('[data-guidance-mode]');
    if (guidanceBtn) {
      santaGuidanceMode = guidanceBtn.getAttribute('data-guidance-mode') || 'normal';
      santaSuggestedMode = null;
      renderOverlay();
      focusSantaChatInput();
      return;
    }

    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    if (actionEl.hasAttribute('disabled')) return;
    if (actionEl.classList.contains('eoc-backdrop') && e.target !== actionEl) return;

    const action = actionEl.getAttribute('data-action');
    const activeForUnlock = getActiveAudio();
    const turningMusicOff = action === 'toggle-music'
      && !(activeForUnlock?.isMuted ? activeForUnlock.isMuted() : muted)
      && !(activeForUnlock?.isMusicMuted ? activeForUnlock.isMusicMuted() : musicMuted);
    if (!turningMusicOff) {
      activeForUnlock?.unlock?.();
    }
    callbacks.onUiSound('uiClick');

    switch (action) {
      case 'enter-adventure':
        if (landingTransitioning) return;
        getActiveAudio()?.unlock?.();
        getActiveAudio()?.startAmbient?.();
        landingTransitioning = true;
        renderOverlay();
        if (landingTransitionTimer) window.clearTimeout(landingTransitionTimer);
        landingTransitionTimer = window.setTimeout(() => {
          landingTransitionTimer = null;
          landingVisible = false;
          landingTransitioning = false;
          santaHasSpokenTitle = false;
          renderOverlay();
          triggerDashboardDialogue();
        }, reducedMotion ? 20 : 460);
        break;
      case 'play-dashboard':
        hideWelcomeBubbleImmediately();
        if (savedProgress) {
          modalView = 'playChoice';
          renderHud();
          renderOverlay();
        } else {
          cancelPendingDashboardSpeech();
          setSantaPose('happy', 1800);
          applySantaAvatarPose('happy');
          modalView = null;
          clearCopyFeedback();
          callbacks.onPlay();
        }
        break;
      case 'view-ending':
        modalView = 'campaignEnding';
        renderHud();
        renderOverlay();
        break;
      case 'continue-game':
        if (!savedProgress || isCampaignComplete(levels, savedProgress)) return;
        cancelPendingDashboardSpeech();
        hideWelcomeBubbleImmediately();
        setSantaPose('happy', 1800);
        setSantaPose('happy', 1800);
        applySantaAvatarPose('happy');
        modalView = null;
        clearCopyFeedback();
        callbacks.onSelectLevel(getContinueLevelIndex());
        break;
      case 'ask-restart-game':
        hideWelcomeBubbleImmediately();
        modalView = 'confirmRestart';
        renderHud();
        renderOverlay();
        break;
      case 'confirm-restart-game':
        hideWelcomeBubbleImmediately();
        clearSavedProgress();
        savedProgress = null;
        lastSantaLevelIntro = -1;
        levelBriefDismissed = false;
        lastBriefKey = '';
        santaChatMessages = [];
        santaChatPending = false;
        santaSuggestedMode = null;
        cancelPendingDashboardSpeech();
        santaText = '';
        setSantaPose('happy', 1800);
        applySantaAvatarPose('happy');
        modalView = null;
        clearCopyFeedback();
        callbacks.onPlay();
        break;
      case 'toggle-reduced-motion':
        reducedMotion = !reducedMotion;
        applyReducedMotionPref(reducedMotion);
        renderOverlay();
        break;
      case 'play':
        hideWelcomeBubbleImmediately();
        getActiveAudio()?.unlock?.();
        cancelPendingDashboardSpeech();
        setSantaPose('happy', 1800);
        applySantaAvatarPose('happy');
        modalView = null;
        clearCopyFeedback();
        callbacks.onPlay();
        break;
      case 'toggle-santa-chat':
        hideWelcomeBubbleImmediately();
        santaChatOpen = !santaChatOpen;
        if (!santaChatOpen) stopMicRecognition();
        renderHud();
        renderOverlay();
        if (santaChatOpen) focusSantaChatInput();
        break;
      case 'close-santa-chat':
        santaChatOpen = false;
        stopMicRecognition();
        renderHud();
        renderOverlay();
        break;
      case 'santa-mic':
        toggleMicRecognition();
        break;
      case 'open-levels':
        hideWelcomeBubbleImmediately();
        expandedChapterId = null;
        modalView = 'levelSelect';
        renderHud();
        renderOverlay();
        break;
      case 'open-instructions':
        hideWelcomeBubbleImmediately();
        modalView = 'instructions';
        renderHud();
        renderOverlay();
        break;
      case 'open-audio':
        hideWelcomeBubbleImmediately();
        modalView = 'audio';
        renderHud();
        renderOverlay();
        break;
      case 'toggle-browser-tts':
        santa.setAllowBrowserSpeech(!santa.isBrowserSpeechAllowed());
        renderOverlay();
        break;
      case 'close-modal':
        modalView = null;
        renderHud();
        renderOverlay();
        break;
      case 'start-tutorial':
        hideWelcomeBubbleImmediately();
        modalView = null;
        renderHud();
        renderOverlay();
        if (state.screen === 'title') {
          callbacks.onPlay();
          window.setTimeout(startTutorial, 280);
        } else {
          // Replaying the tour from the pause menu must also resume the room;
          // otherwise the tutorial closes while the game stays frozen.
          if (state.screen === 'paused') callbacks.onPauseToggle(false);
          startTutorial();
        }
        break;
      case 'mute':
        muted = !muted;
        updateMuteButton();
        renderSantaCard();
        updateVoiceStatusDom();
        if (state.screen === 'title' || state.screen === 'paused') renderOverlay();
        callbacks.onMuteToggle(muted);
        break;
      case 'toggle-music': {
        const active = getActiveAudio();
        const curMuted = active?.isMuted ? active.isMuted() : muted;
        const curMusicMuted = active?.isMusicMuted ? active.isMusicMuted() : musicMuted;
        const currentlyOn = !curMuted && !curMusicMuted;
        if (currentlyOn) {
          musicMuted = true;
          active?.setMusicMuted(true);
        } else {
          musicMuted = false;
          if (curMuted) {
            muted = false;
            active?.setMuted(false);
            callbacks.onMuteToggle(false);
          }
          active?.unlock?.();
          active?.setMusicMuted(false);
        }
        callbacks.onMusicToggle(musicMuted);
        updateMuteButton();
        renderOverlay();
        break;
      }
      case 'toggle-sfx': {
        sfxMuted = !sfxMuted;
        const active = getActiveAudio();
        if (active) {
          active.unlock();
          if (muted && !sfxMuted) {
            muted = false;
            callbacks.onMuteToggle(false);
          }
          active.setSfxMuted(sfxMuted);
        }
        callbacks.onSfxToggle(sfxMuted);
        updateMuteButton();
        renderOverlay();
        break;
      }
      case 'pause':
        callbacks.onPauseToggle(true);
        break;
      case 'resume':
        callbacks.onPauseToggle(false);
        break;
      case 'restart':
        modalView = null;
        clearCopyFeedback();
        callbacks.onRestartRoom();
        break;
      case 'rewind':
        if (!canRewindNow()) return;
        flashKeyIndicator('rewind');
        callbacks.onRewind();
        break;
      case 'hint': {
        flashKeyIndicator('hint');
        const openingHint = !state.hint;
        if (openingHint) {
          showSantaLine({
            levelId: state.levelId,
            levelIndex: state.levelIndex,
            levelName: state.levelName,
            objective: state.objective,
            melody: state.melody,
            melodyProgress: state.melodyProgress,
            turn: state.turn,
            echoCount: Array.isArray(state.echoes) ? state.echoes.length : 0,
            type: 'hint',
          }, { autoSpeak: true, pose: 'thinking', poseDurationMs: 4200, force: true });
        }
        callbacks.onHint();
        break;
      }
      case 'santa-voice': {
        const nextVoiceMuted = !santa.isVoiceMuted();
        santa.setVoiceMuted(nextVoiceMuted);
        if (!nextVoiceMuted && santaVisible && !santa.wasSkipped?.()) santa.replay();
        root.querySelectorAll('[data-action="santa-voice"]').forEach((btn) => {
          const isPill = btn.classList.contains('eoc-audio-pill');
          const longLabel = isPill || btn.getAttribute('data-voice-label') === 'santa';
          const voiceOn = !nextVoiceMuted;
          btn.textContent = longLabel
            ? `Santa Voice: ${voiceOn ? 'On' : 'Off'}`
            : `Voice: ${voiceOn ? 'On' : 'Off'}`;
          btn.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
          if (isPill) {
            btn.classList.toggle('is-on', voiceOn);
            btn.classList.toggle('is-off', !voiceOn);
          }
        });
        renderSantaCard();
        updateInlineSantaDom();
        updateVoiceStatusDom();
        break;
      }
      case 'santa-welcome-replay':
        if (state.screen === 'title' && !modalView) {
          santa.replay();
          updateVoiceStatusDom();
        }
        break;
      case 'santa-welcome-skip':
        if (state.screen === 'title') {
          santaLineToken += 1;
          if (typeof santa.skip === 'function') santa.skip();
          else santa.stopSpeaking?.();
          updateVoiceStatusDom();
        }
        break;
      case 'santa-replay':
        santaVisible = true;
        renderSantaCard();
        santa.replay();
        updateVoiceStatusDom();
        break;
      case 'santa-skip':
        // Skip stops voice only. Subtitles stay on screen in cards, inline
        // boxes, and chat messages; the status says honestly that voice stopped.
        santaLineToken += 1;
        if (typeof santa.skip === 'function') santa.skip();
        else santa.stopSpeaking();
        renderSantaCard();
        updateInlineSantaDom();
        updateVoiceStatusDom();
        break;
      case 'copy-report':
        void handleCopyRunReport();
        break;
      case 'santa-collapse':
        santaCollapsed = !santaCollapsed;
        renderSantaCard();
        break;
      case 'dismiss-level-brief':
        levelBriefDismissed = true;
        renderHud();
        break;
      case 'next-level':
      case 'victory-continue':
        clearCopyFeedback();
        callbacks.onNextLevel();
        break;
      case 'title':
        modalView = null;
        landingVisible = false;
        landingTransitioning = false;
        santaHasSpokenTitle = false;
        lastSantaLevelIntro = -1;
        santaLineToken += 1;
        santa.stopSpeaking?.();
        santaVisible = false;
        santaText = '';
        clearCopyFeedback();
        callbacks.onReturnToTitle();
        break;
      default:
        break;
    }
  };

  // Visual press feedback on the compact keycap strip
  const onKeyDown = (e) => {
    const k = e.key.toLowerCase();
    const typing = isEditableTarget(e.target) || isEditableTarget(document.activeElement);

    if (k === 'escape' && santaChatOpen) {
      e.preventDefault();
      santaChatOpen = false;
      stopMicRecognition();
      renderHud();
      renderOverlay();
      return;
    }

    if (k === 'escape' && modalView) {
      e.preventDefault();
      modalView = null;
      renderHud();
      renderOverlay();
      return;
    }

    // Never handle or flash gameplay shortcuts while typing or inside a modal dialog.
    if (typing || santaChatOpen || modalView) {
      if (
        k === 'enter'
        && !e.shiftKey
        && !e.isComposing
        && santaChatOpen
        && e.target?.matches?.('[data-role="santa-chat-input"]')
      ) {
        e.preventDefault();
        const input = e.target;
        const q = input.value || '';
        input.value = '';
        void submitSantaQuestion(q);
      }
      return;
    }

    if (k === 'm') {
      flashKeyIndicator('mute');
      return;
    }
    if (state.screen === 'playing') {
      if (k === 'w' || k === 'a' || k === 's' || k === 'd' || e.key.startsWith('Arrow')) flashKeyIndicator('move');
      else if (k === ' ') flashKeyIndicator('wait');
      else if (k === 'r') {
        if (canRewindNow()) flashKeyIndicator('rewind');
      } else if (k === 'backspace') flashKeyIndicator('restart');
      else if (k === 'h') flashKeyIndicator('hint');
      else if (k === 'escape') flashKeyIndicator('pause');
    }
  };

  const onInput = (e) => {
    const slider = e.target.closest('[data-vol]');
    if (!slider) return;
    const channel = slider.getAttribute('data-vol');
    const pct = Math.max(0, Math.min(100, Number(slider.value) || 0));
    const active = getActiveAudio();
    if (channel === 'music') active?.setMusicVolume?.(pct / 100);
    else if (channel === 'sfx') active?.setSfxVolume?.(pct / 100);
    else if (channel === 'voice') santa.setVoiceVolume(pct / 100);
    const label = elOverlayHost.querySelector(`[data-vol-label="${channel}"]`);
    if (label) label.textContent = `${pct}%`;
  };

  const onSubmit = (e) => {
    const form = e.target.closest('[data-role="santa-chat-form"]');
    if (!form) return;
    e.preventDefault();
    const input = form.querySelector('[data-role="santa-chat-input"], input[name="question"], textarea[name="question"]');
    const q = input?.value || '';
    if (input) input.value = '';
    void submitSantaQuestion(q);
  };

  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('submit', onSubmit);
  window.addEventListener('keydown', onKeyDown);
  const onViewportResize = () => scheduleLayoutMeasure();
  window.addEventListener('resize', onViewportResize);

  if (typeof ResizeObserver !== 'undefined') {
    layoutResizeObserver = new ResizeObserver(() => scheduleLayoutMeasure());
    for (const el of [elHud, elCompanionRail, elBottom, elLevelBrief, elSantaCard]) {
      if (el) layoutResizeObserver.observe(el);
    }
  }

  // Initial render
  renderHud();
  renderOverlay();
  scheduleLayoutMeasure();

  return {
    updateState,
    getRunReport() {
      return formatRunReport(getRunReportPayload());
    },
    setMuted(value) {
      muted = !!value;
      updateMuteButton();
      if (state.screen === 'title' || state.screen === 'paused' || modalView === 'audio') {
        renderOverlay();
      }
    },
    openModal(name) {
      modalView = name === 'levelSelect' || name === 'instructions' ? name : null;
      renderHud();
      renderOverlay();
    },
    startTutorial,
    stopTutorial,
    flashKeyIndicator,
    destroy() {
      stopTutorial();
      stopMicRecognition();
      clearCopyFeedback();
      clearWelcomeBubbleTimers();
      santa.destroy();
      if (melodyResetTimer) {
        window.clearTimeout(melodyResetTimer);
        melodyResetTimer = null;
      }
      for (const timer of keyHighlightTimers.values()) {
        window.clearTimeout(timer);
      }
      keyHighlightTimers.clear();
      root.removeEventListener('click', onClick);
      root.removeEventListener('input', onInput);
      root.removeEventListener('submit', onSubmit);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportResize);
      if (layoutResizeObserver) {
        layoutResizeObserver.disconnect();
        layoutResizeObserver = null;
      }
      if (layoutRafId) {
        if (typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(layoutRafId);
        else window.clearTimeout(layoutRafId);
        layoutRafId = 0;
      }
      if (landingTransitionTimer) {
        window.clearTimeout(landingTransitionTimer);
        landingTransitionTimer = null;
      }
      autoAnimateControllers = [];
      root.innerHTML = '';
    },
  };
}
