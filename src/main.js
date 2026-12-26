import './styles.css';

import { ACTIONS } from './game/actions.js';
import { GameController, PHASES } from './game/gameController.js';
import { LEVELS } from './game/levels.js';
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
  LEVELS.map((level, index) => ({
    index,
    id: level.id,
    name: level.title,
    subtitle: `Level ${level.number ?? index + 1}`,
    treeTier: index + 1,
    minEchoes: index + 1,
    idea: level.objective,
    objective: level.objective,
  })),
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

// Per-session campaign totals shown on the level select and victory screens.
const solvedStats = new Map();

function createLevelTracking() {
  return {
    attempts: 1,
    rewinds: 0,
    mistakes: 0,
    recentMoves: [],
    recentMistakes: [],
    startedAt: Date.now(),
  };
}

let levelTracking = createLevelTracking();

function resetLevelTracking() {
  levelTracking = createLevelTracking();
}

function recordMistake(message) {
  levelTracking.mistakes += 1;
  levelTracking.recentMistakes.push(message);
  if (levelTracking.recentMistakes.length > 10) {
    levelTracking.recentMistakes.splice(0, levelTracking.recentMistakes.length - 10);
  }
}

let hintVisible = false;
let lastDirection = 'down';
let ui = null;

function getCampaignStats() {
  const entries = [...solvedStats.values()];
  return {
    totalTurns: entries.reduce((sum, entry) => sum + entry.turns, 0),
    totalEchoes: entries.reduce((sum, entry) => sum + entry.echoes, 0),
    completedLevels: [...solvedStats.keys()],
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
  snapshot.attempts = levelTracking.attempts;
  snapshot.rewinds = levelTracking.rewinds;
  snapshot.mistakes = levelTracking.mistakes;
  snapshot.recentMoves = [...levelTracking.recentMoves];
  snapshot.recentMistakes = [...levelTracking.recentMistakes];
  snapshot.levelStartedAt = levelTracking.startedAt;
  return snapshot;
}

function sync() {
  const snapshot = buildSnapshot();
  renderer.setState(snapshot);
  ui.updateState(snapshot);
}

function recordSolvedLevel() {
  solvedStats.set(controller.level.id, {
    turns: controller.tick,
    echoes: controller.echoCount,
  });
}

function processEngineEvents(events = [], melodyBefore = 0) {
  let melodyCursor = melodyBefore;
  for (const event of events) {
    switch (event.type) {
      case 'moved':
        audio.play('step', { isEcho: event.actor > 0 });
        break;
      case 'blocked':
        audio.play('blocked');
        if (event.actor === 0) {
          recordMistake(
            event.gateId
              ? `blocked by closed gate ${event.gateId}`
              : `blocked by a wall at (${event.at.x},${event.at.y})`,
          );
        }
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
      case 'bellRung': {
        // Echoes pass actor > 0 so they use the echo bell sound.
        audio.play('bell', { note: event.note, actor: event.actor });
        // Track real wrong-note resets for Santa's context. Passing over G or E
        // before any progress is made does not reset the melody and is not a
        // mistake; only a drop from active progress is.
        const melody = Array.isArray(controller.level.melody) ? controller.level.melody : [];
        const nextProgress = Number.isInteger(event.progress) ? event.progress : melodyCursor;
        if (melody.length > 0 && melodyCursor > 0 && nextProgress < melodyCursor) {
          const expected = melodyCursor < melody.length ? melody[melodyCursor] : melody[melody.length - 1];
          recordMistake(`wrong bell ${event.note} (expected ${expected})`);
        }
        melodyCursor = nextProgress;
        // The melodyComplete cue is played once from the synced state in audio.syncState().
        break;
      }
      default:
        break;
    }
  }
}

function performAction(action) {
  if (controller.phase !== PHASES.PLAYING) return false;

  const melodyBefore = Array.isArray(controller.level.melody)
    ? controller.sim.melodyProgress
    : 0;
  const result = controller.handleAction(action);
  if (!result.accepted) return false;

  levelTracking.recentMoves.push(action);
  if (levelTracking.recentMoves.length > 20) {
    levelTracking.recentMoves.splice(0, levelTracking.recentMoves.length - 20);
  }

  if (action === WAIT) {
    audio.play('wait');
  }
  processEngineEvents(result.events, melodyBefore);

  const direction = ACTION_DIRECTIONS[action];
  if (direction) lastDirection = direction;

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

  levelTracking.rewinds += 1;
  levelTracking.attempts = controller.echoCount + 1;
  levelTracking.recentMoves = [];

  audio.play('rewind');
  lastDirection = 'down';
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
  }

  resetLevelTracking();
  controller.startGame();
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
  resetLevelTracking();
  sync();
}

function nextLevelFromUI() {
  const result = controller.nextLevel();
  if (!result.accepted) return;

  ui.stopTutorial();
  hintVisible = false;
  lastDirection = 'down';
  resetLevelTracking();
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
  resetLevelTracking();
  audio.play('restart');
  sync();
}

function returnToTitleFromUI() {
  controller.returnToTitle();
  ui.stopTutorial();
  hintVisible = false;
  lastDirection = 'down';
  resetLevelTracking();
  sync();
}

function setMuted(muted) {
  audio.setMuted(muted);
  ui.setMuted(muted);
}

ui = createGameUI(uiRoot, {
  levels: UI_LEVELS,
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
});

function isTutorialOpen() {
  return Boolean(
    uiRoot.querySelector('.eoc-tut-card, .eoc-tut-scrim') ||
      document.querySelector('.driver-overlay, .driver-popover'),
  );
}

function hasModalOpen() {
  return Boolean(
    uiRoot.querySelector(
      '#eoc-levels-heading, #eoc-rules-heading, #eoc-chat-heading, #eoc-audio-heading, #eoc-restart-heading, #eoc-choice-heading',
    ),
  );
}

function isTypingTarget(target) {
  return (
    target instanceof Element &&
    Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
  );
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

  // Typing in Ask Santa or any form must never move the player or restart.
  if (isTypingTarget(event.target)) return;
  if (isTutorialOpen()) return;
  // Let the presentation layer close its own modals.
  if (hasModalOpen()) return;

  const lower = key.toLowerCase();

  // Mute is available on every screen without a modal.
  if (lower === 'm') {
    event.preventDefault();
    const muted = audio.toggleMute();
    ui.setMuted(muted);
    return;
  }

  switch (controller.phase) {
    case PHASES.TITLE:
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
