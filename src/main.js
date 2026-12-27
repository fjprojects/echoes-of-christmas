import './styles.css';

import { ACTIONS } from './game/actions.js';
import { GameController, PHASES } from './game/gameController.js';
import { CHAPTERS, LEVELS, LEVEL_BY_ID } from './game/levels.js';
import { createAudio } from './presentation/audio.js';
import {
  controllerToPresentationState,
  createRenderer,
} from './presentation/renderer.js';
import { createGameUI } from './presentation/ui.js';

const { UP, DOWN, LEFT, RIGHT, WAIT } = ACTIONS;

const KEY_ACTIONS = new Map([
  ['ArrowUp', UP],
  ['w', UP],
  ['W', UP],
  ['ArrowDown', DOWN],
  ['s', DOWN],
  ['S', DOWN],
  ['ArrowLeft', LEFT],
  ['a', LEFT],
  ['A', LEFT],
  ['ArrowRight', RIGHT],
  ['d', RIGHT],
  ['D', RIGHT],
  [' ', WAIT],
  ['.', WAIT],
]);

const UI_DIRECTIONS = Object.freeze({
  up: UP,
  down: DOWN,
  left: LEFT,
  right: RIGHT,
  wait: WAIT,
});

const ACTION_DIRECTIONS = Object.freeze({
  [UP]: 'up',
  [DOWN]: 'down',
  [LEFT]: 'left',
  [RIGHT]: 'right',
});

const UI_LEVELS = Object.freeze(
  LEVELS.map((level, index) => {
    const meta = LEVEL_BY_ID[level.id] || {};
    return {
      index,
      id: level.id,
      name: level.title,
      subtitle: `Level ${level.number ?? index + 1}`,
      treeTier: index + 1,
      minEchoes: meta.minEchoes ?? level.minEchoes ?? 1,
      idea: level.objective,
      objective: level.objective,
      santaIntro: meta.santaIntro || '',
      challenge: meta.challenge || '',
      hint: level.hint || '',
      chapterId: meta.chapterId || '',
      chapterNumber: meta.chapterNumber || 1,
      chapterTitle: meta.chapterTitle || '',
      chapterReward: meta.chapterReward || '',
      chapterCompletion: meta.chapterCompletion || '',
      difficulty: meta.difficulty || '',
      parTurns: meta.parTurns ?? null,
      unlockAfter: meta.unlockAfter ?? null,
    };
  }),
);

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');

if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing #game-canvas element.');
}
if (!(uiRoot instanceof HTMLElement)) {
  throw new Error('Missing #ui-root element.');
}

const controller = new GameController(LEVELS);
const audio = createAudio();
const renderer = createRenderer(canvas);

const PROGRESS_STORAGE_KEY = 'echoes-of-christmas-progress';

function loadBestRecords() {
  const bestTurns = {};
  const bestStars = {};
  try {
    const raw = window.localStorage?.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return { bestTurns, bestStars };
    const parsed = JSON.parse(raw);
    if (parsed?.bestTurns && typeof parsed.bestTurns === 'object') {
      for (const [id, value] of Object.entries(parsed.bestTurns)) {
        const n = Number(value);
        if (Number.isFinite(n) && n > 0) bestTurns[id] = Math.round(n);
      }
    }
    if (parsed?.bestStars && typeof parsed.bestStars === 'object') {
      for (const [id, value] of Object.entries(parsed.bestStars)) {
        const s = Number(value);
        if (Number.isFinite(s) && s >= 1 && s <= 3) bestStars[id] = Math.round(s);
      }
    }
  } catch {
    // Ignore storage read errors in restricted browsers.
  }
  return { bestTurns, bestStars };
}

function computeStarsForLevel(turns, parTurns) {
  if (!Number.isFinite(turns) || turns <= 0 || !Number.isFinite(parTurns) || parTurns <= 0) return 0;
  if (turns <= Math.ceil(parTurns)) return 3;
  if (turns <= Math.ceil(parTurns * 1.5)) return 2;
  return 1;
}

// Per-session campaign totals and persistent best-turn / best-star records.
const solvedStats = new Map();
const initialBest = loadBestRecords();
let bestTurnsById = initialBest.bestTurns;
let bestStarsById = initialBest.bestStars;

let hintVisible = false;
let lastDirection = 'down';
let ui = null;
let actionSeq = 0;
let lastAction = null;

function recordAction(type, details = {}) {
  actionSeq += 1;
  lastAction = { seq: actionSeq, type, ...details };
  return lastAction;
}

function getCampaignStats() {
  const entries = [...solvedStats.values()];
  return {
    totalTurns: entries.reduce((sum, entry) => sum + entry.turns, 0),
    totalEchoes: entries.reduce((sum, entry) => sum + entry.echoes, 0),
    completedLevels: [...solvedStats.keys()],
    bestTurns: { ...bestTurnsById },
    bestStars: { ...bestStarsById },
  };
}

function directionFromLog(log, tick) {
  let direction = 'down';
  if (!Array.isArray(log)) return direction;
  const end = Math.min(tick, log.length);
  for (let index = 0; index < end; index += 1) {
    const next = ACTION_DIRECTIONS[log[index]];
    if (next) direction = next;
  }
  return direction;
}

function buildSnapshot() {
  const snapshot = controllerToPresentationState(controller);
  const tick = controller.tick;
  const logs = controller.echoLogs;

  if (snapshot.player) {
    snapshot.player = { ...snapshot.player, dir: lastDirection };
  }

  snapshot.echoes = snapshot.echoes.map((echo, index) => ({
    ...echo,
    dir: directionFromLog(logs[index], tick),
  }));

  snapshot.hint = hintVisible ? snapshot.hint : '';
  snapshot.stats = getCampaignStats();
  snapshot.lastAction = lastAction;
  return snapshot;
}

function sync() {
  const snapshot = buildSnapshot();
  renderer.setState(snapshot);
  ui.updateState(snapshot);
}

function recordSolvedLevel() {
  const levelId = controller.level.id;
  const turns = controller.tick;
  const parTurns = LEVEL_BY_ID[levelId]?.parTurns ?? null;
  const earnedStars = computeStarsForLevel(turns, parTurns);
  solvedStats.set(levelId, {
    turns,
    echoes: controller.echoCount,
    stars: earnedStars,
  });
  const prevBest = bestTurnsById[levelId];
  if (!Number.isFinite(prevBest) || turns < prevBest) {
    bestTurnsById[levelId] = turns;
  }
  const prevStars = bestStarsById[levelId] ?? 0;
  if (earnedStars > prevStars) {
    bestStarsById[levelId] = earnedStars;
  }
}

function processEngineEvents(events = []) {
  for (const event of events) {
    switch (event.type) {
      case 'moved':
        audio.play('step', { isEcho: event.actor > 0 });
        break;
      case 'blocked':
        audio.play('blocked');
        break;
      case 'plateOn':
        audio.play('plateOn');
        break;
      case 'plateOff':
        audio.play('plateOff');
        break;
      case 'latched':
        audio.play('plateOn');
        break;
      case 'gateOpened':
        audio.play('gateOpen');
        break;
      case 'gateClosed':
        audio.play('gateClose');
        break;
      case 'bellRung':
        // Echoes pass actor > 0 so they use the echo bell sound.
        audio.play('bell', { note: event.note, actor: event.actor });
        // The melodyComplete cue is played once from the synced state in audio.syncState().
        break;
      case 'hazardHit':
        audio.play('blocked');
        break;
      default:
        break;
    }
  }
}

function performAction(action) {
  if (controller.phase !== PHASES.PLAYING) return false;

  const result = controller.handleAction(action);
  if (!result.accepted) return false;

  if (action === WAIT) {
    audio.play('wait');
  }
  processEngineEvents(result.events);

  const direction = ACTION_DIRECTIONS[action];
  if (direction) lastDirection = direction;

  recordAction('action', {
    action,
    actionName: String(action || '').toLowerCase(),
    events: Array.isArray(result.events) ? result.events : [],
    solved: Boolean(result.solved),
  });

  if (result.solved) {
    recordSolvedLevel();
  }

  sync();

  if (result.solved) {
    audio.play('levelComplete');
    renderer.triggerEvent('levelComplete', {
      treeTier: Math.min(3, controller.levelIndex + 1),
    });
  }

  return true;
}

function rewindTimeline() {
  const result = controller.resetTimeline();
  if (!result.accepted) return false;

  audio.play('rewind');
  lastDirection = 'down';
  recordAction('rewind', { events: Array.isArray(result.events) ? result.events : [] });
  sync();
  return true;
}

function toggleHint() {
  if (controller.phase !== PHASES.PLAYING) return;
  hintVisible = !hintVisible;
  sync();
}

function handlePause(shouldPause) {
  const result = controller.setPaused(shouldPause);
  if (!result.accepted) return;

  if (shouldPause) {
    ui.stopTutorial();
  }
  sync();
}

function playFromStart() {
  ui.stopTutorial();
  hintVisible = false;
  lastDirection = 'down';

  if (controller.phase === PHASES.TITLE || controller.phase === PHASES.COMPLETE) {
    solvedStats.clear();
    try {
      if (!window.localStorage?.getItem(PROGRESS_STORAGE_KEY)) {
        bestTurnsById = {};
        bestStarsById = {};
      }
    } catch {
      // Ignore storage access errors.
    }
  }

  controller.startGame();
  recordAction('levelStart', { source: 'play', levelIndex: controller.levelIndex });
  sync();
}

function selectLevelFromUI(levelIndex) {
  try {
    controller.selectLevel(levelIndex);
  } catch (error) {
    console.error(error);
    return;
  }

  ui.stopTutorial();
  hintVisible = false;
  lastDirection = 'down';
  recordAction('levelStart', { source: 'select', levelIndex: controller.levelIndex });
  sync();
}

function nextLevelFromUI() {
  const result = controller.nextLevel();
  if (!result.accepted) return;

  ui.stopTutorial();
  hintVisible = false;
  lastDirection = 'down';
  recordAction('levelStart', {
    source: result.complete ? 'campaignComplete' : 'next',
    levelIndex: controller.levelIndex,
    complete: Boolean(result.complete),
  });
  sync();

  if (result.complete) {
    audio.play('victory');
  }
}

function restartRoomFromUI() {
  const result = controller.restartRoom();
  if (!result.accepted) return;

  ui.stopTutorial();
  hintVisible = false;
  lastDirection = 'down';
  audio.play('restart');
  recordAction('restart', { levelIndex: controller.levelIndex });
  sync();
}

function returnToTitleFromUI() {
  controller.returnToTitle();
  ui.stopTutorial();
  hintVisible = false;
  lastDirection = 'down';
  recordAction('title', {});
  sync();
}

function setMuted(muted) {
  audio.setMuted(muted);
  ui.setMuted(muted);
}

ui = createGameUI(uiRoot, {
  levels: UI_LEVELS,
  chapters: CHAPTERS,
  muted: audio.isMuted(),
  onPlay: playFromStart,
  onSelectLevel: selectLevelFromUI,
  onRestartRoom: restartRoomFromUI,
  onRewind: rewindTimeline,
  onPauseToggle: handlePause,
  onHint: toggleHint,
  onNextLevel: nextLevelFromUI,
  onMuteToggle: setMuted,
  onMoveInput: (direction) => {
    const action = UI_DIRECTIONS[direction];
    if (action) performAction(action);
  },
  onReturnToTitle: returnToTitleFromUI,
  onUiSound: (eventName) => audio.play(eventName),
  onLayoutChange: (insets) => renderer.setInsets(insets),
});

function isTutorialOpen() {
  return Boolean(
    uiRoot.querySelector('.eoc-tut-card, .eoc-tut-scrim') ||
      document.querySelector('.driver-overlay, .driver-popover'),
  );
}

function hasLandingOpen() {
  return Boolean(uiRoot.querySelector('[data-role="landing-screen"]'));
}

function hasModalOpen() {
  return Boolean(
    uiRoot.querySelector(
      '#eoc-levels-heading, #eoc-rules-heading, #eoc-audio-heading, #eoc-restart-heading, #eoc-choice-heading, #eoc-chat-heading',
    ),
  );
}

function isEditableElement(el) {
  if (!(el instanceof Element)) return false;
  if (el.closest('input, textarea, select')) return true;
  return Boolean(
    el.closest('[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]'),
  );
}

function isTypingInField(event) {
  return isEditableElement(event?.target) || isEditableElement(document.activeElement);
}

function isButtonFocused() {
  return (
    document.activeElement instanceof Element &&
    Boolean(document.activeElement.closest('button'))
  );
}

function onKeyDown(event) {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.isComposing
  ) {
    return;
  }

  const { key } = event;
  if (typeof key !== 'string' || key.length === 0) return;

  if (isTutorialOpen()) return;

  // Never steal keystrokes while the player is typing in an input/textarea/select/contenteditable
  // or while a dialog modal (such as Ask Santa, Settings, or Level Select) is open.
  if (isTypingInField(event) || hasModalOpen()) return;

  const lower = key.toLowerCase();

  // Mute is available on every screen outside text fields and modals.
  if (lower === 'm') {
    event.preventDefault();
    const muted = audio.toggleMute();
    ui.setMuted(muted);
    return;
  }

  switch (controller.phase) {
    case PHASES.TITLE:
      if (hasLandingOpen()) {
        if (key === 'Enter' && !isButtonFocused()) {
          event.preventDefault();
          uiRoot.querySelector('[data-action="enter-adventure"]')?.click();
        }
        return;
      }
      if (key === 'Enter' && !isButtonFocused()) {
        event.preventDefault();
        playFromStart();
      }
      return;

    case PHASES.PLAYING: {
      if (key === 'Escape') {
        event.preventDefault();
        handlePause(true);
        return;
      }
      if (lower === 'h') {
        event.preventDefault();
        toggleHint();
        return;
      }
      if (lower === 'r') {
        event.preventDefault();
        rewindTimeline();
        return;
      }
      if (key === 'Backspace') {
        event.preventDefault();
        restartRoomFromUI();
        return;
      }

      const action = KEY_ACTIONS.get(key);
      if (action) {
        event.preventDefault();
        performAction(action);
      }
      return;
    }

    case PHASES.PAUSED:
      if (key === 'Escape') {
        event.preventDefault();
        handlePause(false);
      }
      return;

    case PHASES.SOLVED:
      if (key === 'Enter' && !isButtonFocused()) {
        event.preventDefault();
        nextLevelFromUI();
      }
      return;

    case PHASES.COMPLETE:
      if (key === 'Enter' && !isButtonFocused()) {
        event.preventDefault();
        playFromStart();
      }
      return;

    default:
      return;
  }
}

// Capture phase ensures gameplay keys are handled before the UI's visual
// keycap feedback and its modal/tutorial Escape handling.
window.addEventListener('keydown', onKeyDown, true);

window.addEventListener('beforeunload', () => {
  renderer.destroy();
  ui.destroy();
  audio.destroy();
});

sync();
audio.startAmbient();
