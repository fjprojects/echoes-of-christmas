import test from 'node:test';
import assert from 'node:assert/strict';

import { ACTIONS } from '../src/game/actions.js';
import { LEVELS } from '../src/game/levels.js';
import { GameController } from '../src/game/gameController.js';
import { buildProgressPayload, interpretSantaResponse } from '../src/presentation/api.js';
import { controllerToPresentationState } from '../src/presentation/renderer.js';
import {
  SANTA_SCRIPTS,
  createSantaStoryteller,
  getFallbackDialogue,
} from '../src/presentation/santa.js';
import { classifySantaTransition } from '../src/presentation/santaLogic.js';

const { LEFT, RIGHT, WAIT } = ACTIONS;
const repeat = (action, count) => Array(count).fill(action);
const ECHO_CHOIR_SOLVE = [...repeat(WAIT, 5), ...repeat(RIGHT, 9)];

const melodySnapshot = (controller) => controllerToPresentationState(controller);

function playAll(controller, actions) {
  for (const action of actions) {
    assert.equal(controller.handleAction(action).accepted, true);
  }
}

function santaLineFor(transition, snapshot) {
  if (!transition.encouragement) return '';
  return getFallbackDialogue({
    levelId: snapshot.levelId,
    levelIndex: snapshot.levelIndex,
    type: 'encouragement',
    progressTag: transition.encouragement,
  });
}

test('Level 4 entry shows the real intro and never the wrong-bell line', () => {
  const intro = getFallbackDialogue({ levelId: 'echo-choir', type: 'intro' });
  assert.match(intro, /C, then G, then E/);
  assert.doesNotMatch(intro, /wrong bell/i);

  const fromLevel3 = classifySantaTransition(
    { levelIndex: 2, melody: [], melodyProgress: 0, turn: 15, echoes: [{}] },
    { levelIndex: 3, melody: ['C', 'G', 'E'], melodyProgress: 0, turn: 0, echoes: [] },
  );
  assert.equal(fromLevel3.levelChanged, true);
  assert.equal(fromLevel3.wrongBell, false);
  assert.equal(fromLevel3.encouragement, null);
  assert.equal(fromLevel3.clearDialogue, true);

  const noMoveYet = classifySantaTransition(
    { levelIndex: 3, melody: ['C', 'G', 'E'], melodyProgress: 0, turn: 0, echoes: [] },
    { levelIndex: 3, melody: ['C', 'G', 'E'], melodyProgress: 0, turn: 0, echoes: [] },
  );
  assert.equal(noMoveYet.wrongBell, false);
  assert.equal(noMoveYet.clearDialogue, false);
});

test('real Level 4 bell sequence gives positive C, G, and E reactions', () => {
  const controller = new GameController(LEVELS);
  controller.selectLevel(3);
  let previous = melodySnapshot(controller);

  // Walk right to C: G and E are crossed before C, but they are not played yet.
  playAll(controller, repeat(RIGHT, 6));
  let next = melodySnapshot(controller);
  let transition = classifySantaTransition(previous, next);
  assert.equal(next.melodyProgress, 1);
  assert.equal(transition.encouragement, 'progressMelody1');
  assert.match(santaLineFor(transition, next), /Lovely C note/);
  previous = next;

  // Rewind while on C. The echo will replay the walk and ring C.
  assert.equal(controller.resetTimeline().accepted, true);
  next = melodySnapshot(controller);
  transition = classifySantaTransition(previous, next);
  assert.equal(transition.rewound, true);
  assert.equal(transition.wrongBell, false);
  assert.equal(transition.clearDialogue, true);
  previous = next;

  const tags = [];
  for (const action of ECHO_CHOIR_SOLVE) {
    playAll(controller, [action]);
    next = melodySnapshot(controller);
    transition = classifySantaTransition(previous, next);
    if (transition.wrongBell) tags.push('wrong');
    if (transition.encouragement) tags.push(transition.encouragement);
    previous = next;
  }
  assert.deepEqual(tags, ['progressMelody1', 'progressMelody2', 'progressGate']);
  assert.equal(controller.phase, 'solved');
  assert.equal(controller.tick, 14);
  assert.match(SANTA_SCRIPTS['echo-choir'].progressGate, /bells sang together/i);
});

test('a real wrong bell produces the wrong line; rewind and restart clear it', () => {
  const controller = new GameController(LEVELS);
  controller.selectLevel(3);
  playAll(controller, repeat(RIGHT, 6));
  const afterC = melodySnapshot(controller);
  playAll(controller, [LEFT, LEFT]); // E after C is wrong
  const afterWrong = melodySnapshot(controller);
  assert.equal(afterWrong.melodyProgress, 0);

  let transition = classifySantaTransition(afterC, afterWrong);
  assert.equal(transition.wrongBell, true);
  assert.equal(transition.encouragement, 'progressMelodyReset');
  assert.match(santaLineFor(transition, afterWrong), /Oops, wrong bell/);

  assert.equal(controller.resetTimeline().accepted, true);
  const afterRewind = melodySnapshot(controller);
  transition = classifySantaTransition(afterWrong, afterRewind);
  assert.equal(afterRewind.turn, 0);
  assert.equal(afterRewind.melodyProgress, 0);
  assert.equal(transition.rewound, true);
  assert.equal(transition.wrongBell, false);
  assert.equal(transition.encouragement, null);
  assert.equal(transition.clearDialogue, true);

  // Restart after a rewind starts at turn 0 already. Clearing echoes must
  // still count as a restart so old encouragement is replaced by the intro.
  assert.equal(controller.restartRoom().accepted, true);
  const afterRestartFromRewind = melodySnapshot(controller);
  transition = classifySantaTransition(afterRewind, afterRestartFromRewind);
  assert.equal(afterRestartFromRewind.turn, 0);
  assert.equal(afterRestartFromRewind.echoes.length, 0);
  assert.equal(transition.restarted, true);
  assert.equal(transition.rewound, false);
  assert.equal(transition.wrongBell, false);
  assert.equal(transition.clearDialogue, true);

  // Restart Room after a wrong note is the false-warning case: turns=0,
  // echoes=0, melody 0/3. It must clear the stale wrong line, not replay it.
  const fresh = new GameController(LEVELS);
  fresh.selectLevel(3);
  playAll(fresh, repeat(RIGHT, 6));
  const freshAfterC = melodySnapshot(fresh);
  playAll(fresh, [LEFT, LEFT]);
  assert.equal(classifySantaTransition(freshAfterC, melodySnapshot(fresh)).wrongBell, true);
  const beforeRestart = melodySnapshot(fresh);
  assert.equal(fresh.restartRoom().accepted, true);
  const afterRestart = melodySnapshot(fresh);
  assert.equal(afterRestart.turn, 0);
  assert.equal(afterRestart.echoes.length, 0);
  assert.equal(afterRestart.melodyProgress, 0);
  transition = classifySantaTransition(beforeRestart, afterRestart);
  assert.equal(transition.restarted, true);
  assert.equal(transition.wrongBell, false);
  assert.equal(transition.encouragement, null);
  assert.equal(transition.clearDialogue, true);
});

test('previous-level melody progress does not leak into the next level', () => {
  const transition = classifySantaTransition(
    { levelIndex: 3, melody: ['C', 'G', 'E'], melodyProgress: 3, turn: 14, echoes: [{}] },
    { levelIndex: 0, melody: [], melodyProgress: 0, turn: 0, echoes: [] },
  );
  assert.equal(transition.levelChanged, true);
  assert.equal(transition.wrongBell, false);
  assert.equal(transition.encouragement, null);
  assert.equal(transition.clearDialogue, true);
  assert.match(getFallbackDialogue({ levelId: 'first-echo', type: 'intro' }), /plate A/);
});

test('buildProgressPayload sends complete read-only context field names', () => {
  const now = 1_700_000_010_000;
  const recentMoves = repeat('RIGHT', 25).map((_, index) => `move-${index}`);
  const recentMistakes = repeat('wrong bell', 12).map((_, index) => `mistake-${index}`);
  const payload = buildProgressPayload({
    turn: 8,
    echoes: [{}, {}],
    melodyProgress: 2,
    attempts: 3,
    rewinds: 2,
    mistakes: 4,
    levelStartedAt: now - 5500,
    gates: [{ id: '1', open: false }],
    plates: [{ id: 'A', active: true }],
    switches: [{ id: 'K', latched: false }],
    player: { x: 5, y: 1 },
    recentMoves,
    recentMistakes,
  }, now);

  assert.equal(payload.turn, 8);
  assert.equal(payload.echo_count, 2);
  assert.equal(payload.melody_progress, 2);
  assert.equal(payload.attempts, 3);
  assert.equal(payload.rewinds, 2);
  assert.equal(payload.mistakes, 4);
  assert.equal(payload.time_spent_seconds, 5);
  assert.deepEqual(payload.gates_open, { 1: false });
  assert.deepEqual(payload.plates_active, { A: true });
  assert.deepEqual(payload.switches_latched, { K: false });
  assert.deepEqual(payload.player_position, { x: 5, y: 1 });
  assert.equal(payload.recent_moves.length, 20);
  assert.equal(payload.recent_moves[0], 'move-5');
  assert.equal(payload.recent_mistakes.length, 10);
  assert.equal(payload.recent_mistakes[0], 'mistake-2');
  assert.deepEqual(Object.keys(payload).sort(), [
    'attempts', 'echo_count', 'gates_open', 'melody_progress', 'mistakes',
    'plates_active', 'player_position', 'recent_mistakes', 'recent_moves',
    'rewinds', 'switches_latched', 'time_spent_seconds', 'turn',
  ]);
});

test('Ask Santa keeps the real provider and labels local fallback honestly', () => {
  const groq = interpretSantaResponse(
    { ok: true, status: 200, data: { text: 'The gate needs plate A.', provider: 'groq', mood: 'warm' } },
    'local hint',
  );
  assert.equal(groq.ok, true);
  assert.equal(groq.provider, 'groq');
  assert.equal(groq.text, 'The gate needs plate A.');
  assert.equal(groq.fallbackNotice, '');

  const offline = interpretSantaResponse({ ok: false, networkError: true, data: null }, 'local hint');
  assert.equal(offline.ok, false);
  assert.equal(offline.provider, 'local-fallback');
  assert.equal(offline.text, 'local hint');
  assert.match(offline.fallbackNotice, /could not be reached/i);

  const serverError = interpretSantaResponse({ ok: false, status: 500, data: { error: 'boom' } }, 'local hint');
  assert.match(serverError.fallbackNotice, /500/);
  assert.equal(serverError.provider, 'local-fallback');
});

test('Santa dialogue skip is cleared by a forced intro on restart', async () => {
  const santa = createSantaStoryteller({ fetch: null });
  assert.equal(santa.hasSpeechSupport(), false);
  assert.equal(santa.isBrowserSpeechAllowed(), false);
  const context = { levelId: 'echo-choir', type: 'intro' };

  const updates = [];
  const first = await santa.requestDialogue(context, (result) => updates.push(result));
  assert.equal(first.text, SANTA_SCRIPTS['echo-choir'].intro);
  assert.equal(updates.length, 1);

  santa.skip();
  const skipped = await santa.requestDialogue(context);
  assert.equal(skipped.skipped, true);

  const forced = await santa.requestDialogue(context, null, { force: true });
  assert.equal(forced.skipped, undefined);
  assert.equal(forced.text, SANTA_SCRIPTS['echo-choir'].intro);
  santa.destroy();
});
