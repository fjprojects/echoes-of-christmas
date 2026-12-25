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
import { createSantaStoryteller, getSantaPose, setSantaPose } from './santa.js';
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

function loadSavedProgress() {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem(PROGRESS_STORAGE_KEY) : null;
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const levelIndex = Number.isInteger(parsed.levelIndex) ? Math.max(0, parsed.levelIndex) : 0;
    const completedLevels = Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [];
    const hasProgress = Boolean(parsed.hasProgress || completedLevels.length > 0 || levelIndex > 0 || (parsed.turn ?? 0) > 0 || (parsed.echoCount ?? 0) > 0);
    if (!hasProgress) return null;
    return {
      levelIndex,
      completedLevels,
      turn: Number(parsed.turn ?? 0),
      echoCount: Number(parsed.echoCount ?? 0),
      levelName: typeof parsed.levelName === 'string' ? parsed.levelName : '',
    };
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

function getTutorialSteps() {
  return [
    {
      element: '[data-tut="move"]',
      popover: {
        title: '1. Move',
        description: 'Use the arrow keys or WASD to walk one step at a time.',
      },
    },
    {
      element: '[data-tut="wait"]',
      popover: {
        title: '2. Wait',
        description: 'Press Space to stay still for one turn while your echoes move.',
      },
    },
    {
      element: '[data-tut="rewind"]',
      popover: {
        title: '3. Rewind',
        description: 'Press R or click Rewind to go back to the start. Your last walk stays behind as a glowing echo.',
      },
    },
    {
      element: '[data-tut="echoes"]',
      popover: {
        title: '4. Echoes and Plates',
        description: 'Your echoes repeat every step you took. Leave them on plates to hold gates open for you.',
      },
    },
  ];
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

  // Levels are supplied by the game engine; never duplicate level manifests here.
  const levels = Array.isArray(options.levels) ? options.levels : [];
  const buildId = options.buildId !== undefined ? normalizeBuildId(options.buildId) : BUILD_ID;
  const protoLabel = formatPrototypeLabel(buildId);
  const showProto = shouldShowPrototypeLabel(buildId, { showOverride: options.showPrototypeLabel });
  const santa = options.santa || createSantaStoryteller({
    aiEndpoint: options.santaApiUrl,
    voiceMuted: options.voiceMuted,
  });
  const backend = options.backendClient || createBackendClient({ baseUrl: options.apiBaseUrl });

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
  let savedProgress = loadSavedProgress();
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
  let choirIntroDismissed = false;
  let lastEchoCount = -1;
  let lastTurn = -1;
  let lastLevelIndex = -1;
  let lastMelodyProgress = 0;
  let lastModalView = null;
  let santaVisible = false;
  let santaText = '';
  let santaHasSpokenTitle = false;
  let isReturningVisitor = loadHasVisited() || Boolean(savedProgress);
  if (!isReturningVisitor) {
    saveHasVisited();
  }
  let welcomeBubbleDone = false;
  let welcomeBubbleState = 'hidden'; // 'hidden' | 'showing' | 'fading'
  let welcomeFadeTimer = null;
  let welcomeHideTimer = null;
  let santaChatOpen = false;
  let santaGuidanceMode = 'normal';
  let santaSuggestedMode = null;
  let santaChatMessages = []; // { role: 'player' | 'santa', text: string, mode?: string }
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
  let lastSantaEchoMilestone = 0;
  let lastSantaGateOpen = false;
  let lastSantaLantern = false;
  let lastSantaMelodyStage = 0;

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
      <div class="eoc-choir-intro" data-role="choir-intro" hidden aria-label="Echo Choir introduction">
        <div class="eoc-choir-intro-lines">
          <p><strong>Your goal:</strong> Play C, then G, then E to open the gate.</p>
          <p><strong>Your echo:</strong> A ghost that repeats what you did in your last try.</p>
          <p><strong>How to win:</strong> Work with your ghost to play the bells in the right order.</p>
        </div>
        <button type="button" class="eoc-btn eoc-btn-primary eoc-btn-sm" data-action="dismiss-choir-intro">Got It</button>
      </div>

      <div class="eoc-glass eoc-melody-bar" data-role="melody-bar" hidden aria-live="polite" aria-label="Melody progress"></div>

      <div class="eoc-santa-card" data-role="santa-card" hidden aria-label="Santa storyteller">
        <div class="eoc-santa-avatar">${ICONS.santa}</div>
        <div class="eoc-santa-body">
          <div class="eoc-santa-top">
            <span class="eoc-santa-name">Santa</span>
            <div class="eoc-santa-controls">
              <button type="button" class="eoc-santa-btn" data-action="santa-voice" aria-pressed="true">Voice: On</button>
              <button type="button" class="eoc-santa-btn" data-action="santa-replay">Replay</button>
              <button type="button" class="eoc-santa-btn" data-action="santa-skip">Skip</button>
            </div>
          </div>
          <p class="eoc-santa-text" data-role="santa-text" role="status" aria-live="polite"></p>
        </div>
      </div>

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
  const elEchoCount = root.querySelector('[data-role="echo-count"]');
  const elEchoGoal = root.querySelector('[data-role="echo-goal"]');
  const elEchoPips = root.querySelector('[data-role="echo-pips"]');
  const elChoirIntro = root.querySelector('[data-role="choir-intro"]');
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
    if (elChoirIntro) {
      const showIntro = showHud && isMelodyLevel && !modalView && !choirIntroDismissed;
      elChoirIntro.hidden = !showIntro;
    }

    updateMuteButton();
    updateRewindButton();
    renderSantaCard();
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
    const show = santaVisible && Boolean(santaText) && state.screen === 'playing' && !modalView;
    elSantaCard.hidden = !show;
    elSantaText.textContent = santaText;
    const voiceBtn = elSantaCard.querySelector('[data-action="santa-voice"]');
    if (voiceBtn) {
      const voiceOn = !muted && !santa.isVoiceMuted();
      voiceBtn.textContent = `Voice: ${voiceOn ? 'On' : 'Off'}`;
      voiceBtn.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
    }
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

  function showSantaLine(context, { autoSpeak = true, pose = 'talking', poseDurationMs = 3600, force = false } = {}) {
    santa.requestDialogue(context, (result) => {
      if (result?.skipped) return;
      santaVisible = true;
      setSantaPose(pose, poseDurationMs);
      applySantaAvatarPose(pose);
      santaText = result.text;
      renderSantaCard();
      applySantaAvatarPose(getSantaPose());
      if (state.screen === 'title' || state.screen === 'levelComplete' || state.screen === 'victory') {
        const inlineEl = elOverlayHost.querySelector('[data-role="santa-inline-text"]');
        if (inlineEl) inlineEl.textContent = result.text;
      }
      if (autoSpeak && !result.isUpdate && !muted && !santa.isVoiceMuted()) {
        santa.speak(result.text, result.clipKey, { force });
      }
    }, { force });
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
    const bubble = elOverlayHost.querySelector('[data-role="santa-welcome-bubble"]');
    if (bubble) {
      bubble.hidden = true;
      bubble.classList.remove('is-visible', 'is-fading');
    }
  }

  function startWelcomeBubbleOnce() {
    if (welcomeBubbleDone || state.screen !== 'title' || modalView) return;
    welcomeBubbleDone = true;
    welcomeBubbleState = 'showing';

    const showDurationMs = reducedMotion ? 3200 : 3600;
    const fadeDurationMs = reducedMotion ? 50 : 560;
    clearWelcomeBubbleTimers();
    welcomeFadeTimer = window.setTimeout(() => {
      welcomeFadeTimer = null;
      welcomeBubbleState = 'fading';
      const bubble = elOverlayHost.querySelector('[data-role="santa-welcome-bubble"]');
      if (bubble) {
        bubble.classList.add('is-fading');
      }
      welcomeHideTimer = window.setTimeout(() => {
        welcomeHideTimer = null;
        hideWelcomeBubbleImmediately();
      }, fadeDurationMs);
    }, showDurationMs);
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
    const voiceNote = browserFallback
      ? 'Browser voice fallback is on. Add MP3 clips in public/audio/santa/ for a warm recorded Santa voice.'
      : 'No recorded Santa MP3 clips found yet. Subtitles always show. Turn on browser fallback below only if you want to hear your device voice.';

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
            <p>${escapeHtml(voiceNote)}</p>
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
    const lvlNum = Math.min(levels.length || 4, (savedProgress?.levelIndex ?? 0) + 1);
    const savedName = savedProgress?.levelName || levels[savedProgress?.levelIndex ?? 0]?.name || `Level ${lvlNum}`;
    return `
      <div class="eoc-backdrop" data-action="close-modal">
        <div class="eoc-dialog eoc-dialog-celebrate" role="dialog" aria-modal="true" aria-labelledby="eoc-choice-heading">
          <p class="eoc-kicker">Saved Progress Found</p>
          <h2 id="eoc-choice-heading">Welcome Back!</h2>
          <p class="eoc-dialog-copy">You were at Level ${lvlNum}: ${escapeHtml(savedName)}. Would you like to continue or start fresh?</p>
          <div class="eoc-menu-stack">
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="continue-game">Continue Level ${lvlNum}</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="ask-restart-game">Start Fresh</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="close-modal">Go Back</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildTitleOverlay() {
    const hasSave = Boolean(savedProgress);
    const savedLvlNum = hasSave
      ? Math.max(1, Math.min(levels.length || 4, (savedProgress.levelIndex ?? 0) + 1))
      : 1;
    const greeting = isReturningVisitor
      ? 'Welcome back! The village is waiting for you.'
      : 'Welcome! The village is waiting for you.';
    const bubbleText = isReturningVisitor
      ? 'Ho ho ho! Welcome back to Mistlewick!'
      : 'Ho ho ho! Welcome to Mistlewick!';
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
        </div>

        <div class="eoc-dash-panel">
          <div class="eoc-dash-emblem" aria-hidden="true">${ICONS.star}</div>
          <p class="eoc-eyebrow">Mistlewick Winter Adventure</p>
          <h1 class="eoc-title eoc-dash-title">Echoes of<br><span>Christmas</span></h1>
          <p class="eoc-dash-subtitle">A magical journey through Mistlewick</p>

          <div class="eoc-dash-santa-note" aria-label="Message from Santa">
            <div class="eoc-santa-avatar pose-idle">${ICONS.santa}</div>
            <p>${escapeHtml(greeting)}</p>
          </div>

          <div class="eoc-dash-buttons">
            ${hasSave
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

  function buildLevelSelectOverlay() {
    const completed = new Set(state.stats?.completedLevels || []);
    const countLabel = `${levels.length} ${levels.length === 1 ? 'Level' : 'Levels'}`;

    const cards = levels.map((lvl, idx) => {
      const levelNum = idx + 1;
      const done = completed.has(lvl.id) || completed.has(idx);
      const active = idx === state.levelIndex && state.screen !== 'title';
      const showSub = !isDuplicateLevelLabel(lvl.subtitle, levelNum);
      const desc = lvl.idea || lvl.objective || '';
      const cardEchoes = lvl.id === 'echo-choir' ? 1 : (lvl.minEchoes ?? levelNum);

      return `
        <button type="button" class="eoc-level-card ${done ? 'is-complete' : ''} ${active ? 'is-current' : ''}" data-select-level="${idx}">
          <div class="eoc-level-card-top">
            <span class="eoc-level-num">Level ${levelNum}</span>
            <span class="eoc-level-tier-icon">${ICONS.treeMini(lvl.treeTier ?? levelNum)}</span>
          </div>
          <h3>${escapeHtml(lvl.name || `Level ${levelNum}`)}</h3>
          ${showSub ? `<p class="eoc-level-sub">${escapeHtml(lvl.subtitle)}</p>` : ''}
          ${desc ? `<p class="eoc-level-idea">${escapeHtml(desc)}</p>` : ''}
          <div class="eoc-level-meta">
            <span>${cardEchoes} ${cardEchoes === 1 ? 'Echo' : 'Echoes'}</span>
            <span>${done ? '★ Done' : 'Play →'}</span>
          </div>
        </button>
      `;
    }).join('');

    return `
      <div class="eoc-backdrop" data-action="close-modal">
        <div class="eoc-dialog eoc-dialog-wide" role="dialog" aria-modal="true" aria-labelledby="eoc-levels-heading">
          <div class="eoc-dialog-header">
            <div>
              <p class="eoc-kicker">${escapeHtml(countLabel)}</p>
              <h2 id="eoc-levels-heading">Select a Level</h2>
            </div>
            <div class="eoc-header-right">
              ${buildProtoBadgeHtml(protoLabel, buildId, 'eoc-proto-header', showProto)}
              <button type="button" class="eoc-icon-btn" data-action="close-modal" aria-label="Close level select">✕</button>
            </div>
          </div>
          <div class="eoc-level-grid">${cards}</div>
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
    const isChoir = (Array.isArray(state.melody) && state.melody.length > 0) || state.levelId === 'echo-choir';
    const echoes = Array.isArray(state.echoes) ? state.echoes.length : 0;
    const tier = state.treeTier ?? meta.treeTier ?? state.levelIndex + 1;
    const summaryText = isChoir
      ? 'The bells rang together and lit the tree.'
      : (hasNext ? 'The tree lights up a little more.' : 'You finished the last level.');
    return `
      <div class="eoc-backdrop eoc-backdrop-celebrate">
        <div class="eoc-dialog eoc-dialog-celebrate" role="dialog" aria-modal="true" aria-labelledby="eoc-complete-heading">
          <div class="eoc-celebrate-tree">${ICONS.treeMini(tier)}</div>
          <p class="eoc-kicker">${isChoir ? 'Melody Complete' : 'Level Complete'}</p>
          <h2 id="eoc-complete-heading">${escapeHtml(state.levelName || meta.name || `Level ${(state.levelIndex ?? 0) + 1}`)}</h2>
          <p class="eoc-dialog-copy">${summaryText}</p>
          ${buildSantaInlineBox()}

          <div class="eoc-stat-row">
            <div class="eoc-stat-box"><span>Turns</span><strong>${state.turn ?? 0}</strong></div>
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
      ? '<p class="eoc-chat-empty">Ask Santa anything about this puzzle — like “Why won’t the gate open?” or “What bell comes next?”</p>'
      : santaChatMessages.map((m) => `
          <div class="eoc-chat-msg is-${escapeHtml(m.role)}">
            <strong>${m.role === 'player' ? 'You' : `Santa${m.mode ? ` · ${escapeHtml(GUIDANCE_META[m.mode]?.label || m.mode)}` : ''}`}</strong>
            <p>${escapeHtml(m.text)}</p>
          </div>
        `).join('');
    const pendingHtml = santaChatPending
      ? `<div class="eoc-chat-msg is-santa is-loading" role="status"><strong>Santa · ${escapeHtml(activeMeta.label)}</strong><p>Thinking...</p></div>`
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
              <p class="eoc-kicker">AI Companion · Mode: ${escapeHtml(activeMeta.label)}</p>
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
    santaChatMessages.push({ role: 'player', text: question });
    santaChatPending = true;
    renderOverlay();

    const levelId = state.levelId || levels[state.levelIndex ?? 0]?.id || 'first-echo';
    const progress = buildProgressForBackend();
    const res = await backend.askSanta({
      levelId,
      question,
      guidanceMode: activeMode,
      progress,
    });

    let replyText = '';
    if (res.ok && res.data?.text) {
      replyText = res.data.text;
      santaSuggestedMode = res.data.suggested_mode && res.data.suggested_mode !== activeMode
        ? res.data.suggested_mode
        : null;
    } else {
      const localHint = santa.getFallbackDialogue({
        levelId,
        levelIndex: state.levelIndex ?? 0,
        type: /gate|open|bell|melody/i.test(question) ? 'hint' : 'intro',
      });
      replyText = activeMode === 'beginner'
        ? `Let's take one small step! ${localHint} Tell me when you try that!`
        : (activeMode === 'extra'
            ? `Here are the details: ${localHint}`
            : localHint);
    }

    santaChatMessages.push({ role: 'santa', text: replyText, mode: activeMode });
    santaChatPending = false;
    santaText = replyText;
    santaVisible = true;
    setSantaPose('talking', 3200);
    renderOverlay();
    renderSantaCard();
    if (santaChatOpen) {
      focusSantaChatInput();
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
    } else if (state.screen === 'title') {
      html = buildTitleOverlay();
    } else if (state.screen === 'paused') {
      html = buildPauseOverlay();
    } else if (state.screen === 'levelComplete') {
      html = buildLevelCompleteOverlay();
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
    const prevMelody = Array.isArray(state.melody) ? state.melody : [];
    const prevProg = Number.isInteger(state.melodyProgress) ? state.melodyProgress : 0;
    const prevTurn = Number(state.turn ?? 0);

    state = { ...state, ...nextState };

    const nextMelody = Array.isArray(state.melody) ? state.melody : [];
    const nextProg = Number.isInteger(state.melodyProgress) ? state.melodyProgress : 0;
    const nextTurn = Number(state.turn ?? 0);

    // Reset melody intro card & reset notice when entering a new level
    if (prevLevel !== state.levelIndex) {
      choirIntroDismissed = false;
      melodyResetNotice = '';
      lastSantaEchoMilestone = 0;
      lastSantaGateOpen = false;
      lastSantaLantern = false;
      lastSantaMelodyStage = 0;
      trackedRecentMoves = [];
      trackedRecentMistakes = [];
      trackedAttempts = 1;
      trackedRewinds = 0;
      trackedMistakes = 0;
      trackedLevelStartMs = Date.now();
      lastPlayerPosKey = state.player ? `${state.player.x},${state.player.y}` : '';
      santaSuggestedMode = null;
      if (melodyResetTimer) {
        window.clearTimeout(melodyResetTimer);
        melodyResetTimer = null;
      }
    } else {
      if (nextTurn === 0 && prevTurn > 0) {
        trackedRewinds += 1;
        trackedAttempts += 1;
        if (nextProg === 0) {
          lastSantaMelodyStage = 0;
          lastSantaGateOpen = false;
        }
      }
      const nextPosKey = state.player ? `${state.player.x},${state.player.y}` : '';
      if (nextTurn > prevTurn && state.player) {
        if (nextPosKey !== lastPlayerPosKey) {
          trackedRecentMoves.push(`(${state.player.x},${state.player.y})`);
        } else {
          trackedRecentMoves.push('wait');
        }
        if (trackedRecentMoves.length > 20) trackedRecentMoves = trackedRecentMoves.slice(-20);
      }
      lastPlayerPosKey = nextPosKey;

      if (nextMelody.length > 0 && prevMelody.length > 0) {
      // Distinguish a wrong-note reset (turn moved forward) from rewind (turn reset to 0)
      if (nextProg < prevProg && prevProg > 0 && nextTurn > prevTurn) {
        trackedMistakes += 1;
        trackedRecentMistakes.push('wrong melody bell order');
        if (trackedRecentMistakes.length > 10) trackedRecentMistakes = trackedRecentMistakes.slice(-10);
        melodyResetNotice = nextProg === 1
          ? `Restarted on ${nextMelody[0]}.`
          : `Tune reset — play ${nextMelody[0]} first.`;
        if (melodyResetTimer) window.clearTimeout(melodyResetTimer);
        melodyResetTimer = window.setTimeout(() => {
          melodyResetNotice = '';
          renderHud();
        }, 2600);
        if (state.screen === 'playing') {
          showSantaLine({
            levelId: state.levelId,
            levelIndex: state.levelIndex,
            levelName: state.levelName,
            objective: state.objective,
            melody: nextMelody,
            melodyProgress: nextProg,
            turn: nextTurn,
            echoCount: Array.isArray(state.echoes) ? state.echoes.length : 0,
            type: 'encouragement',
            progressTag: 'progressMelodyReset',
          });
        }
      } else if (nextProg > prevProg || nextTurn === 0) {
        melodyResetNotice = '';
      }
    }
    }
    lastMelodyProgress = nextProg;

    // Smart non-spammy Santa story triggers (never on every movement!)
    const curEchoCount = Array.isArray(state.echoes) ? state.echoes.length : 0;
    const anyGateOpen = Array.isArray(state.gates) && state.gates.some((g) => g.open);
    const anyLanternLit = Array.isArray(state.switches) && state.switches.some((sw) => sw.latched);

    if (state.screen === 'title' && !santaHasSpokenTitle) {
      santaHasSpokenTitle = true;
      // Keep the landing page welcome bubble independent from story dialogue.
      // Santa's actual story intro begins cleanly when entering Level 1.
      santaVisible = false;
    } else if (state.screen === 'playing' && (prevScreen !== 'playing' || prevLevel !== state.levelIndex || lastSantaLevelIntro !== state.levelIndex)) {
      hideWelcomeBubbleImmediately();
      if (lastSantaLevelIntro !== state.levelIndex) {
        lastSantaLevelIntro = state.levelIndex;
        showSantaLine({
          levelId: state.levelId,
          levelIndex: state.levelIndex,
          levelName: state.levelName,
          objective: state.objective,
          melody: nextMelody,
          melodyProgress: nextProg,
          turn: nextTurn,
          echoCount: curEchoCount,
          type: 'intro',
        }, { autoSpeak: true, pose: 'pointing', poseDurationMs: 3800 });
      }
    } else if (state.screen === 'levelComplete' && prevScreen !== 'levelComplete') {
      const isChoirDone = nextMelody.length > 0 || state.levelId === 'echo-choir';
      showSantaLine({
        levelId: state.levelId,
        levelIndex: state.levelIndex,
        levelName: state.levelName,
        objective: state.objective,
        melody: nextMelody,
        melodyProgress: nextProg,
        turn: nextTurn,
        echoCount: curEchoCount,
        type: 'victory',
      }, { autoSpeak: true, pose: 'dancing', poseDurationMs: isChoirDone ? 6000 : 4200 });
    } else if (state.screen === 'victory' && prevScreen !== 'victory') {
      showSantaLine({ type: 'campaignVictory' }, { autoSpeak: true, pose: 'victoryDance', poseDurationMs: 0 });
    } else if (state.screen === 'playing') {
      // Gentle progress encouragements once per milestone
      if (nextMelody.length > 0 && nextProg > lastSantaMelodyStage && nextProg < nextMelody.length) {
        lastSantaMelodyStage = nextProg;
        showSantaLine({
          levelId: state.levelId,
          levelIndex: state.levelIndex,
          levelName: state.levelName,
          objective: state.objective,
          melody: nextMelody,
          melodyProgress: nextProg,
          turn: nextTurn,
          echoCount: curEchoCount,
          type: 'encouragement',
          progressTag: nextProg === 1 ? 'progressMelody1' : 'progressMelody2',
        }, { autoSpeak: true, pose: 'happy', poseDurationMs: 2600 });
      } else if (nextMelody.length > 0 && nextProg >= nextMelody.length && !lastSantaGateOpen) {
        lastSantaGateOpen = true;
        lastSantaMelodyStage = nextProg;
        showSantaLine({
          levelId: state.levelId,
          levelIndex: state.levelIndex,
          levelName: state.levelName,
          objective: state.objective,
          melody: nextMelody,
          melodyProgress: nextProg,
          turn: nextTurn,
          echoCount: curEchoCount,
          type: 'encouragement',
          progressTag: 'progressGate',
        }, { autoSpeak: true, pose: 'dancing', poseDurationMs: 3200 });
      } else if (anyLanternLit && !lastSantaLantern) {
        lastSantaLantern = true;
        showSantaLine({
          levelId: state.levelId,
          levelIndex: state.levelIndex,
          levelName: state.levelName,
          objective: state.objective,
          turn: nextTurn,
          echoCount: curEchoCount,
          type: 'encouragement',
          progressTag: 'progressLantern',
        }, { autoSpeak: true, pose: 'happy', poseDurationMs: 2800 });
      } else if (anyGateOpen && !lastSantaGateOpen) {
        lastSantaGateOpen = true;
        showSantaLine({
          levelId: state.levelId,
          levelIndex: state.levelIndex,
          levelName: state.levelName,
          objective: state.objective,
          turn: nextTurn,
          echoCount: curEchoCount,
          type: 'encouragement',
          progressTag: 'progressGate',
        }, { autoSpeak: true, pose: 'happy', poseDurationMs: 2800 });
      } else if (curEchoCount > lastSantaEchoMilestone && lastSantaEchoMilestone === 0) {
        lastSantaEchoMilestone = curEchoCount;
        showSantaLine({
          levelId: state.levelId,
          levelIndex: state.levelIndex,
          levelName: state.levelName,
          objective: state.objective,
          melody: nextMelody,
          melodyProgress: nextProg,
          turn: nextTurn,
          echoCount: curEchoCount,
          type: 'encouragement',
          progressTag: 'progressEcho',
        }, { autoSpeak: true, pose: 'happy', poseDurationMs: 2800 });
      }
    }

    // Persist lightweight campaign progress so Dashboard Continue restores level.
    if (state.screen === 'playing' || state.screen === 'levelComplete') {
      const nextSave = {
        levelIndex: state.levelIndex ?? 0,
        completedLevels: Array.isArray(state.stats?.completedLevels) ? state.stats.completedLevels : [],
        turn: Number(state.turn ?? 0),
        echoCount: Array.isArray(state.echoes) ? state.echoes.length : 0,
        levelName: state.levelName || levels[state.levelIndex ?? 0]?.name || '',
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
    const steps = getTutorialSteps();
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

    const levelBtn = e.target.closest('[data-select-level]');
    if (levelBtn) {
      const idx = Number(levelBtn.getAttribute('data-select-level'));
      modalView = null;
      lastModalView = null;
      clearCopyFeedback();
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
      else if (id === 'santa') santa.speak(santa.getFallbackDialogue({ levelId: 'echo-choir', type: 'intro' }), 'greeting:ho-ho-ho', { force: true });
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
      case 'play-dashboard':
        if (savedProgress) {
          modalView = 'playChoice';
          renderHud();
          renderOverlay();
        } else {
          setSantaPose('happy', 1800);
          applySantaAvatarPose('happy');
          modalView = null;
          clearCopyFeedback();
          callbacks.onPlay();
        }
        break;
      case 'continue-game':
        if (!savedProgress) return;
        setSantaPose('happy', 1800);
        applySantaAvatarPose('happy');
        modalView = null;
        clearCopyFeedback();
        callbacks.onSelectLevel(savedProgress.levelIndex ?? 0);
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
        getActiveAudio()?.unlock?.();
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
        modalView = null;
        renderHud();
        renderOverlay();
        if (state.screen === 'title') {
          callbacks.onPlay();
          window.setTimeout(startTutorial, 280);
        } else {
          startTutorial();
        }
        break;
      case 'mute':
        muted = !muted;
        updateMuteButton();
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
        renderSantaCard();
        root.querySelectorAll('[data-action="santa-voice"]').forEach((btn) => {
          const isPill = btn.classList.contains('eoc-audio-pill');
          const voiceOn = !nextVoiceMuted;
          btn.textContent = isPill
            ? `Santa Voice: ${voiceOn ? 'On' : 'Off'}`
            : `Voice: ${voiceOn ? 'On' : 'Off'}`;
          btn.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
          if (isPill) {
            btn.classList.toggle('is-on', voiceOn);
            btn.classList.toggle('is-off', !voiceOn);
          }
        });
        break;
      }
      case 'santa-replay':
        santaVisible = true;
        renderSantaCard();
        santa.replay();
        break;
      case 'santa-skip':
        if (typeof santa.skip === 'function') santa.skip();
        else santa.stopSpeaking();
        santaVisible = false;
        renderSantaCard();
        const inlineBox = elOverlayHost.querySelector('.eoc-santa-inline');
        if (inlineBox) inlineBox.hidden = true;
        break;
      case 'copy-report':
        void handleCopyRunReport();
        break;
      case 'dismiss-choir-intro':
        choirIntroDismissed = true;
        renderHud();
        break;
      case 'next-level':
      case 'victory-continue':
        clearCopyFeedback();
        callbacks.onNextLevel();
        break;
      case 'title':
        modalView = null;
        lastSantaLevelIntro = -1;
        santa.stopSpeaking();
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

  // Initial render
  renderHud();
  renderOverlay();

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
      autoAnimateControllers = [];
      root.innerHTML = '';
    },
  };
}
