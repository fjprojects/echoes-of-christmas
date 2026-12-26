import test from 'node:test';
import assert from 'node:assert/strict';

import { ACTIONS } from '../src/game/actions.js';
import { LEVELS } from '../src/game/levels.js';
import { GameController } from '../src/game/gameController.js';
import { controllerToPresentationState } from '../src/presentation/renderer.js';

const { UP, DOWN, LEFT, RIGHT, WAIT } = ACTIONS;

const repeat = (action, count) => Array(count).fill(action);

const L1_TO_PLATE = [RIGHT, RIGHT];
const L1_SOLVE = [
  ...repeat(RIGHT, 5),
  ...repeat(DOWN, 6),
  ...repeat(RIGHT, 5),
];
const L3_TO_B = [...repeat(UP, 6), ...repeat(RIGHT, 4)];
const L3_TO_C = [
  ...repeat(UP, 6),
  ...repeat(RIGHT, 9),
  ...repeat(DOWN, 6),
  RIGHT,
  LEFT,
  UP,
  UP,
];
const L3_SOLVE = [...L3_TO_C, LEFT, DOWN, ...repeat(LEFT, 4)];
const ECHO_CHOIR_TO_C = repeat(RIGHT, 6);
const ECHO_CHOIR_SOLVE = [...repeat(WAIT, 5), ...repeat(RIGHT, 9)];

function playAll(controller, actions) {
  for (const action of actions) {
    assert.equal(controller.handleAction(action).accepted, true);
  }
}

test('controllerToPresentationState maps title, gameplay, pause, and level-complete screens', () => {
  const controller = new GameController(LEVELS);
  const level1 = LEVELS[0];

  let snapshot = controllerToPresentationState(controller);
  assert.equal(snapshot.screen, 'title');
  assert.equal(snapshot.levelIndex, 0);
  assert.equal(snapshot.levelId, 'first-echo');
  assert.equal(snapshot.levelName, 'The First Echo');
  assert.equal(snapshot.levelSubtitle, 'Level 1');
  assert.equal(snapshot.objective, level1.objective);
  assert.equal(snapshot.hint, level1.hint);
  assert.equal(snapshot.gridWidth, 13);
  assert.equal(snapshot.gridHeight, 9);
  assert.equal(snapshot.grid.length, 9);
  assert.equal(snapshot.grid[0].length, 13);
  assert.equal(snapshot.grid[0][0], '#');
  assert.equal(snapshot.grid[1][1], '.');
  assert.equal(snapshot.grid[7][11], '.', 'goal tile is rendered as a Star Socket, not a wall');
  assert.deepEqual(snapshot.start, { x: 1, y: 1 });
  assert.deepEqual(snapshot.exit, { x: 11, y: 7, unlocked: true });
  assert.deepEqual(snapshot.player, { x: 1, y: 1, dir: 'down' });
  assert.deepEqual(snapshot.plates, [
    { id: 'A', x: 3, y: 1, linkId: 'A', active: false },
  ]);
  assert.deepEqual(snapshot.switches, []);
  assert.deepEqual(snapshot.gates, [
    {
      id: '1',
      x: 6,
      y: 4,
      linkId: '1',
      requiresPlates: ['A'],
      requiresSwitches: [],
      open: false,
      closingSoon: false,
    },
  ]);

  controller.startGame();
  playAll(controller, L1_TO_PLATE);
  snapshot = controllerToPresentationState(controller);
  assert.equal(snapshot.screen, 'playing');
  assert.equal(snapshot.turn, 2);
  assert.deepEqual(snapshot.player, { x: 3, y: 1, dir: 'down' });
  assert.equal(snapshot.plates[0].active, true);
  assert.equal(snapshot.gates[0].open, true);

  controller.resetTimeline();
  snapshot = controllerToPresentationState(controller);
  assert.equal(snapshot.turn, 0);
  assert.equal(snapshot.echoes.length, 1);
  assert.deepEqual(snapshot.player, { x: 1, y: 1, dir: 'down' });
  assert.equal(snapshot.echoes[0].x, 1);
  assert.equal(snapshot.echoes[0].y, 1);
  assert.equal(snapshot.echoes[0].finished, false);
  assert.equal(snapshot.plates[0].active, false);
  assert.equal(snapshot.gates[0].open, false);

  controller.pause();
  snapshot = controllerToPresentationState(controller);
  assert.equal(snapshot.screen, 'paused');

  controller.resume();
  playAll(controller, L1_SOLVE);
  snapshot = controllerToPresentationState(controller);
  assert.equal(snapshot.screen, 'levelComplete');
  assert.equal(snapshot.treeTier, 1);
  assert.equal(snapshot.turn, 16);
  assert.equal(snapshot.echoes.length, 1);
  assert.equal(snapshot.echoes[0].finished, true);
});

test('controllerToPresentationState includes multi-plate gates, switches, and victory state', () => {
  const originalFour = ['first-echo', 'two-hands', 'lantern-grove', 'echo-choir'].map((id) =>
    LEVELS.find((lvl) => lvl.id === id),
  );
  const controller = new GameController(originalFour);

  controller.selectLevel(2);
  let snapshot = controllerToPresentationState(controller);
  const level3 = originalFour[2];

  assert.equal(snapshot.screen, 'playing');
  assert.equal(snapshot.levelIndex, 2);
  assert.equal(snapshot.levelId, 'lantern-grove');
  assert.equal(snapshot.levelName, level3.title);
  assert.equal(snapshot.levelSubtitle, 'Level 11');
  assert.equal(snapshot.minEchoes, 3);
  assert.equal(snapshot.gridWidth, 15);
  assert.equal(snapshot.gridHeight, 11);
  assert.deepEqual(
    snapshot.plates.map(({ id, x, y, active }) => ({ id, x, y, active })),
    [
      { id: 'A', x: 2, y: 6, active: false },
      { id: 'B', x: 6, y: 2, active: false },
      { id: 'C', x: 11, y: 6, active: false },
    ],
  );
  assert.deepEqual(
    snapshot.switches.map(({ id, x, y, latched }) => ({ id, x, y, latched })),
    [{ id: 'K', x: 12, y: 8, latched: false }],
  );
  assert.deepEqual(
    snapshot.gates.map(({ id, requiresPlates, requiresSwitches, open }) => ({
      id,
      requiresPlates,
      requiresSwitches,
      open,
    })),
    [
      { id: '1', requiresPlates: ['A'], requiresSwitches: [], open: false },
      { id: '2', requiresPlates: ['B'], requiresSwitches: [], open: false },
      { id: '3', requiresPlates: ['C'], requiresSwitches: ['K'], open: false },
    ],
  );

  playAll(controller, [UP, UP]);
  controller.resetTimeline();
  playAll(controller, L3_TO_B);
  controller.resetTimeline();
  playAll(controller, L3_TO_C);
  snapshot = controllerToPresentationState(controller);
  assert.equal(snapshot.plates.every((plate) => plate.active), true);
  assert.equal(snapshot.switches[0].latched, true);
  assert.equal(snapshot.gates.every((gate) => gate.open), true);

  controller.resetTimeline();
  playAll(controller, L3_SOLVE);
  snapshot = controllerToPresentationState(controller);
  assert.equal(snapshot.screen, 'levelComplete');
  assert.equal(snapshot.treeTier, 1);
  assert.equal(snapshot.turn, 31);

  const next = controller.nextLevel();
  assert.equal(next.accepted, true);
  assert.equal(next.complete, false);
  snapshot = controllerToPresentationState(controller);
  assert.equal(snapshot.screen, 'playing');
  assert.equal(snapshot.levelIndex, 3);
  assert.equal(snapshot.levelId, 'echo-choir');
  assert.equal(snapshot.levelName, 'The Echo Choir');
  assert.equal(snapshot.levelSubtitle, 'Level 16');
  assert.equal(snapshot.gridWidth, 12);
  assert.equal(snapshot.gridHeight, 3);
  assert.equal(snapshot.gates[0].open, false);

  playAll(controller, ECHO_CHOIR_TO_C);
  assert.equal(controller.resetTimeline().accepted, true);
  playAll(controller, ECHO_CHOIR_SOLVE);
  snapshot = controllerToPresentationState(controller);
  assert.equal(snapshot.screen, 'levelComplete');
  assert.equal(snapshot.turn, 14);
  assert.equal(snapshot.treeTier, 1);
  assert.equal(snapshot.gates[0].open, true);

  const complete = controller.nextLevel();
  assert.equal(complete.complete, true);
  snapshot = controllerToPresentationState(controller);
  assert.equal(snapshot.screen, 'victory');
  assert.equal(snapshot.treeTier, 3);
});
