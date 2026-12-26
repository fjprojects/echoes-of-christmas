import test from 'node:test';
import assert from 'node:assert/strict';

import { ACTIONS } from '../src/game/actions.js';
import { LEVELS, RAW_LEVELS } from '../src/game/levels.js';
import {
  compileLevel,
  createAttempt,
  deriveWorld,
  getEchoAction,
  step,
} from '../src/game/simulation.js';
import { GameController, PHASES } from '../src/game/gameController.js';

const { UP, DOWN, LEFT, RIGHT, WAIT } = ACTIONS;

const byId = (id) => LEVELS.find((lvl) => lvl.id === id);
const ORIGINAL_FOUR = [
  byId('first-echo'),
  byId('two-hands'),
  byId('lantern-grove'),
  byId('echo-choir'),
];

const repeat = (action, count) => Array(count).fill(action);

function rawTestLevel(map, gateRules = {}, extra = {}) {
  return {
    id: 'test-level',
    number: 0,
    title: 'Test Level',
    objective: '',
    hint: '',
    map,
    gateRules,
    ...extra,
  };
}

function compileTest(map, gateRules = {}) {
  return compileLevel(rawTestLevel(map, gateRules));
}

function playAll(controller, actions) {
  let lastResult = null;
  for (const action of actions) {
    lastResult = controller.handleAction(action);
    assert.equal(
      lastResult.accepted,
      true,
      `Expected ${action} to advance the timeline.`,
    );
  }
  return lastResult;
}

function rewind(controller) {
  const result = controller.resetTimeline();
  assert.equal(result.accepted, true, 'Expected resetTimeline() to succeed.');
  return result;
}

// Small fixtures keep mechanics tests independent of the authored campaign.
const DOT_MAP = ['#######', '#S...T#', '#######'];
const PLATE_GATE_MAP = ['#########', '#S.A.1.T#', '#########'];
const SWITCH_MAP = ['#######', '#S.K.T#', '#######'];
const SWITCH_PLATE_GATE_MAP = ['#########', '#S.K.C3T#', '#########'];
const GATE_HOLD_MAP = ['##########', '#S.A.1..T#', '##########'];
const BELL_PRACTICE_MAP = [
  '###########',
  '#S.c.g.e.T#',
  '###########',
];
const BELL_GATE_MAP = [
  '############',
  '#S.c.g.e.1T#',
  '############',
];
const BELL_LAB_MAP = [
  '#######',
  '#.....#',
  '#..e..#',
  '#..g..#',
  '#.cS..#',
  '#....T#',
  '#######',
];
const BELL_CROSS_MAP = [
  '#####',
  '#.e.#',
  '#cSg#',
  '#.T.#',
  '#####',
];

function compileBellTest(map, melody = ['C', 'G', 'E'], gateRules = {}) {
  return compileLevel(rawTestLevel(map, gateRules, { melody }));
}

function bellEvents(result) {
  return result.events.filter((event) => event.type === 'bellRung');
}

function playerAloneCanSolve(level) {
  const start = createAttempt(level, 0);
  const queue = [start];
  const seen = new Set([
    `${start.positions[0].x},${start.positions[0].y}|${start.melodyProgress}`,
  ]);
  const actions = Object.values(ACTIONS);

  while (queue.length > 0) {
    const sim = queue.shift();
    for (const action of actions) {
      const result = step(level, sim, [action]);
      if (result.solved) return true;
      const player = result.sim.positions[0];
      const key = `${player.x},${player.y}|${result.sim.melodyProgress}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(result.sim);
    }
  }

  return false;
}

// Reference solutions from the technical blueprint.
const L1_TO_PLATE = [RIGHT, RIGHT];
const L1_SOLVE = [
  ...repeat(RIGHT, 5),
  ...repeat(DOWN, 6),
  ...repeat(RIGHT, 5),
];

const L2_TO_B = [...repeat(RIGHT, 5), ...repeat(DOWN, 4), LEFT];
const L2_SOLVE = [...L2_TO_B, RIGHT, DOWN, DOWN, ...repeat(RIGHT, 3)];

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

test('reference levels compile with the documented layout and gate wiring', () => {
  assert.equal(RAW_LEVELS.length, 25);
  assert.equal(LEVELS.length, 25);
  assert.ok(Object.isFrozen(RAW_LEVELS));
  assert.ok(Object.isFrozen(LEVELS));

  const [level1, level2, level3] = ORIGINAL_FOUR;

  assert.deepEqual([level1.cols, level1.rows], [13, 9]);
  assert.deepEqual(level1.spawn, { x: 1, y: 1 });
  assert.deepEqual(level1.goal, { x: 11, y: 7 });
  assert.deepEqual(level1.plates, [{ id: 'A', x: 3, y: 1 }]);
  assert.deepEqual(level1.switches, []);
  assert.deepEqual(level1.gates, [
    {
      id: '1',
      x: 6,
      y: 4,
      requiresPlates: ['A'],
      requiresSwitches: [],
      requiresMelody: false,
    },
  ]);

  assert.deepEqual([level2.cols, level2.rows], [13, 9]);
  assert.deepEqual(level2.spawn, { x: 1, y: 1 });
  assert.deepEqual(level2.goal, { x: 9, y: 7 });
  assert.deepEqual(level2.plates, [
    { id: 'A', x: 3, y: 1 },
    { id: 'B', x: 5, y: 5 },
  ]);
  assert.deepEqual(level2.gates, [
    {
      id: '1',
      x: 6,
      y: 3,
      requiresPlates: ['A'],
      requiresSwitches: [],
      requiresMelody: false,
    },
    {
      id: '2',
      x: 6,
      y: 6,
      requiresPlates: ['A', 'B'],
      requiresSwitches: [],
      requiresMelody: false,
    },
  ]);

  assert.deepEqual([level3.cols, level3.rows], [15, 11]);
  assert.deepEqual(level3.spawn, { x: 2, y: 8 });
  assert.deepEqual(level3.goal, { x: 6, y: 7 });
  assert.deepEqual(level3.plates, [
    { id: 'A', x: 2, y: 6 },
    { id: 'B', x: 6, y: 2 },
    { id: 'C', x: 11, y: 6 },
  ]);
  assert.deepEqual(level3.switches, [{ id: 'K', x: 12, y: 8 }]);
  assert.deepEqual(level3.gates, [
    {
      id: '1',
      x: 4,
      y: 2,
      requiresPlates: ['A'],
      requiresSwitches: [],
      requiresMelody: false,
    },
    {
      id: '2',
      x: 11,
      y: 4,
      requiresPlates: ['B'],
      requiresSwitches: [],
      requiresMelody: false,
    },
    {
      id: '3',
      x: 9,
      y: 7,
      requiresPlates: ['C'],
      requiresSwitches: ['K'],
      requiresMelody: false,
    },
  ]);

  assert.equal(level3.plateAt.get('11,6'), 'C');
  assert.equal(level3.switchAt.get('12,8'), 'K');
  assert.equal(level3.gateAt.get('9,7'), '3');
});

test('The Echo Choir compiles with bells, melody, and a melody gate', () => {
  const level = byId('echo-choir');

  assert.equal(level.id, 'echo-choir');
  assert.equal(level.title, 'The Echo Choir');
  assert.deepEqual([level.cols, level.rows], [12, 3]);
  assert.deepEqual(level.spawn, { x: 1, y: 1 });
  assert.deepEqual(level.goal, { x: 10, y: 1 });
  assert.deepEqual(level.bells, [
    { id: 'c', note: 'C', x: 7, y: 1 },
    { id: 'e', note: 'E', x: 5, y: 1 },
    { id: 'g', note: 'G', x: 3, y: 1 },
  ]);
  assert.deepEqual(level.melody, ['C', 'G', 'E']);
  assert.deepEqual(level.plates, []);
  assert.deepEqual(level.switches, []);
  assert.deepEqual(level.gates, [
    {
      id: '1',
      x: 9,
      y: 1,
      requiresPlates: [],
      requiresSwitches: [],
      requiresMelody: true,
    },
  ]);
  assert.equal(level.bellAt.get('3,1'), level.bells[2]);
  assert.equal(level.bellAt.get('5,1'), level.bells[1]);
  assert.equal(level.bellAt.get('7,1'), level.bells[0]);
});

test('compileLevel rejects malformed maps and invalid gate wiring', () => {
  assert.doesNotThrow(() => compileTest(['#####', '#S.T#', '#####']));

  const invalid = (mapOrRaw, gateRules, pattern) => {
    const raw = Array.isArray(mapOrRaw)
      ? rawTestLevel(mapOrRaw, gateRules)
      : mapOrRaw;
    assert.throws(() => compileLevel(raw), pattern);
  };

  invalid(null, undefined, /object/);
  invalid({ ...rawTestLevel(DOT_MAP), title: '' }, undefined, /title/);
  invalid(rawTestLevel(['#####', '#S.T#', '####']), undefined, /rectangular/);
  invalid(rawTestLevel(['#####', '#S.T#', '####.']), undefined, /enclosed by walls/);
  invalid(rawTestLevel(['#####', '#..T#', '#####']), undefined, /missing a spawn/);
  invalid(rawTestLevel(['######', '#SS.T#', '######']), undefined, /more than one spawn/);
  invalid(rawTestLevel(['#####', '#S..#', '#####']), undefined, /missing a goal/);
  invalid(rawTestLevel(['######', '#S.TT#', '######']), undefined, /more than one goal/);
  invalid(rawTestLevel(['######', '#S.?T#', '######']), undefined, /unsupported tile/);
  invalid(rawTestLevel(['#######', '#SKK.T#', '#######']), undefined, /more than one switch/);
  invalid(rawTestLevel(['#######', '#S11.T#', '#######']), undefined, /more than one gate "1"/);
  invalid(rawTestLevel(['#######', '#S.1.T#', '#######']), {}, /needs a gateRules entry/);
  invalid(rawTestLevel(['#####', '#S.T#', '#####'], { 1: { plates: ['A'] } }), undefined, /missing gate "1"/);
  invalid(rawTestLevel(['#######', '#S.1.T#', '#######'], { 1: { plates: [], switches: [] } }), undefined, /at least one plate, switch, or melody/);
  invalid(
    rawTestLevel(
      ['#######', '#S.1.T#', '#######'],
      { 1: { plates: [], switches: [], melody: false } },
    ),
    undefined,
    /at least one plate, switch, or melody/,
  );
  invalid(rawTestLevel(['#######', '#Scc.T#', '#######']), undefined, /more than one bell "c"/);
  invalid(
    rawTestLevel(['#######', '#S.c.T#', '#######'], {}, { melody: 'C' }),
    undefined,
    /melody must be an array/,
  );
  invalid(
    rawTestLevel(['#######', '#S.c.T#', '#######'], {}, { melody: ['G'] }),
    undefined,
    /unknown bell note "G"/,
  );
  invalid(
    rawTestLevel(
      ['########', '#S.c.1T#', '########'],
      { 1: { melody: 'yes' } },
      { melody: ['C'] },
    ),
    undefined,
    /melody requirement must be true or false/,
  );
  invalid(
    rawTestLevel(
      ['########', '#S.c.1T#', '########'],
      { 1: { melody: true } },
    ),
    undefined,
    /requires a melody, but the level has no melody/,
  );
  invalid(rawTestLevel(['#######', '#S.1.T#', '#######'], { 1: { plates: ['Z'] } }), undefined, /unknown plate "Z"/);
  invalid(rawTestLevel(['#######', '#S.1.T#', '#######'], { 1: { switches: ['K'] } }), undefined, /unknown switch "K"/);
  invalid(rawTestLevel(['#######', '#S.1.T#', '#######'], { 1: { plates: 'A' } }), undefined, /non-array plate/);
  invalid(
    rawTestLevel(['#######', '#SA1.T#', '#######'], { 1: { plates: ['A', 'A'] } }),
    undefined,
    /lists plate "A" more than once/,
  );
  invalid(rawTestLevel(DOT_MAP, []), undefined, /gateRules must be an object/);
});

test('createAttempt creates independent actor positions and unlatched switches', () => {
  const level = byId('lantern-grove');
  const sim = createAttempt(level, 3);

  assert.equal(sim.tick, 0);
  assert.equal(sim.positions.length, 4);
  for (const position of sim.positions) {
    assert.deepEqual(position, { x: 2, y: 8 });
  }
  assert.notEqual(sim.positions[0], sim.positions[1]);
  assert.deepEqual(sim.latches, { K: false });
  assert.equal(sim.melodyProgress, 0);
  assert.ok(Object.isFrozen(sim));
  assert.ok(Object.isFrozen(sim.positions));
  assert.ok(Object.isFrozen(sim.positions[0]));
  assert.ok(Object.isFrozen(sim.latches));

  const solo = createAttempt(LEVELS[0]);
  assert.equal(solo.positions.length, 1);
  assert.throws(() => createAttempt(level, -1), /non-negative integer/);
  assert.throws(() => createAttempt(level, 1.5), /non-negative integer/);
});

test('plates and gates update on the following tick, and a closed gate blocks a turn', () => {
  const level = compileTest(PLATE_GATE_MAP, { 1: { plates: ['A'] } });
  const start = createAttempt(level);
  const startJson = JSON.stringify(start);

  assert.deepEqual(deriveWorld(level, start), {
    plates: { A: false },
    latches: {},
    gates: { 1: false },
  });

  let result = step(level, start, [RIGHT]);
  assert.equal(result.sim.tick, 1);
  assert.deepEqual(result.sim.positions[0], { x: 2, y: 1 });
  assert.equal(deriveWorld(level, result.sim).gates['1'], false);

  result = step(level, result.sim, [RIGHT]);
  assert.deepEqual(result.sim.positions[0], { x: 3, y: 1 });
  let world = deriveWorld(level, result.sim);
  assert.equal(world.plates.A, true);
  assert.equal(world.gates['1'], true);
  assert.ok(result.events.some((event) => event.type === 'plateOn'));
  assert.ok(result.events.some((event) => event.type === 'gateOpened'));

  const onPlateSim = result.sim;
  result = step(level, onPlateSim, [RIGHT]);
  assert.deepEqual(result.sim.positions[0], { x: 4, y: 1 });
  world = deriveWorld(level, result.sim);
  assert.equal(world.plates.A, false);
  assert.equal(world.gates['1'], false);
  assert.ok(result.events.some((event) => event.type === 'plateOff'));
  assert.ok(result.events.some((event) => event.type === 'gateClosed'));
  assert.equal(deriveWorld(level, onPlateSim).gates['1'], true, 'earlier state must be untouched');

  const beforeBump = JSON.stringify(result.sim);
  const bump = step(level, result.sim, [RIGHT]);
  assert.equal(bump.sim.tick, 4);
  assert.deepEqual(bump.sim.positions[0], { x: 4, y: 1 });
  assert.equal(bump.events[0].type, 'blocked');
  assert.equal(bump.events[0].gateId, '1');
  assert.equal(JSON.stringify(result.sim), beforeBump, 'step must not mutate its input');
  assert.equal(JSON.stringify(start), startJson, 'original state must remain untouched');
});

test('step validates intent count and action codes', () => {
  const level = compileTest(DOT_MAP);
  const sim = createAttempt(level, 1);

  assert.equal(getEchoAction(Object.freeze([RIGHT]), 0), RIGHT);
  assert.equal(getEchoAction([RIGHT], 1), WAIT);
  assert.throws(() => getEchoAction('not a log', 0), /array/);
  assert.throws(() => getEchoAction([RIGHT], -1), /non-negative integer/);

  assert.throws(() => step(level, sim, 'RIGHT'), /array/);
  assert.throws(() => step(level, sim, [RIGHT]), /Expected 2 intents/);
  assert.throws(() => step(level, sim, [RIGHT, 'JUMP']), /Unknown action/);
  assert.throws(() => step(level, sim, [RIGHT, WAIT, WAIT]), /Expected 2 intents/);
});

test('WAIT and blocked commands consume turns and are recorded verbatim', () => {
  const level = compileTest(DOT_MAP);
  const controller = new GameController([level]);

  assert.equal(controller.phase, PHASES.TITLE);
  assert.equal(controller.handleAction(RIGHT).accepted, false);
  assert.equal(controller.resetTimeline().accepted, false);
  assert.equal(controller.nextLevel().accepted, false);

  controller.startGame();

  let result = controller.handleAction(WAIT);
  assert.equal(result.accepted, true);
  assert.equal(controller.tick, 1);
  assert.deepEqual(controller.sim.positions[0], { x: 1, y: 1 });
  assert.deepEqual(controller.recording, [WAIT]);

  result = controller.handleAction(UP);
  assert.equal(result.accepted, true);
  assert.equal(result.events[0].type, 'blocked');
  assert.equal(result.events[0].gateId, null);
  assert.equal(result.events[0].actor, 0);
  assert.equal(controller.tick, 2);
  assert.deepEqual(controller.sim.positions[0], { x: 1, y: 1 });
  assert.deepEqual(controller.recording, [WAIT, UP]);

  const beforeInvalid = controller.sim;
  assert.throws(() => controller.handleAction('JUMP'), /Unknown action/);
  assert.equal(controller.sim, beforeInvalid);
  assert.equal(controller.tick, 2);
  assert.deepEqual(controller.recording, [WAIT, UP]);
});

test('echoes replay in lockstep, wait after exhaustion, ignore collisions, and never trigger the goal', () => {
  const level = compileTest(DOT_MAP);
  const log = Object.freeze([RIGHT, RIGHT]);
  let sim = createAttempt(level, 1);

  let result = step(level, sim, [RIGHT, getEchoAction(log, 0)]);
  assert.deepEqual(result.sim.positions, [
    { x: 2, y: 1 },
    { x: 2, y: 1 },
  ]);
  assert.equal(result.solved, false);

  result = step(level, result.sim, [RIGHT, getEchoAction(log, 1)]);
  assert.deepEqual(result.sim.positions, [
    { x: 3, y: 1 },
    { x: 3, y: 1 },
  ]);

  // The echo's log is exhausted: it waits and remains at (3,1).
  result = step(level, result.sim, [WAIT, getEchoAction(log, 2)]);
  assert.deepEqual(result.sim.positions, [
    { x: 3, y: 1 },
    { x: 3, y: 1 },
  ]);
  assert.equal(result.sim.tick, 3);

  result = step(level, result.sim, [RIGHT, getEchoAction(log, 3)]);
  assert.deepEqual(result.sim.positions, [
    { x: 4, y: 1 },
    { x: 3, y: 1 },
  ]);
  assert.deepEqual(result.events, [
    {
      type: 'moved',
      actor: 0,
      action: RIGHT,
      from: { x: 3, y: 1 },
      to: { x: 4, y: 1 },
    },
  ]);

  // A blocked echo move consumes that tick's log entry; the next entry works.
  const blockedLog = Object.freeze([UP, RIGHT, RIGHT]);
  let echoSim = createAttempt(level, 1);
  result = step(level, echoSim, [WAIT, getEchoAction(blockedLog, 0)]);
  assert.deepEqual(result.sim.positions[1], { x: 1, y: 1 });
  assert.equal(result.sim.tick, 1);
  assert.equal(result.events[0].type, 'blocked');
  assert.equal(result.events[0].actor, 1);
  assert.equal(result.events[0].gateId, null);
  echoSim = result.sim;

  result = step(level, echoSim, [WAIT, getEchoAction(blockedLog, 1)]);
  assert.deepEqual(result.sim.positions[1], { x: 2, y: 1 });
  echoSim = result.sim;

  result = step(level, echoSim, [WAIT, getEchoAction(blockedLog, 2)]);
  assert.deepEqual(result.sim.positions[1], { x: 3, y: 1 });

  // An echo reaching or occupying the tree does not complete the level.
  const goalLog = Object.freeze([RIGHT, RIGHT, RIGHT, RIGHT]);
  let goalSim = createAttempt(level, 1);
  for (let tick = 0; tick < goalLog.length; tick += 1) {
    result = step(level, goalSim, [WAIT, getEchoAction(goalLog, tick)]);
    goalSim = result.sim;
    assert.equal(result.solved, false);
  }
  assert.deepEqual(goalSim.positions[1], { x: 5, y: 1 });
  assert.equal(
    result.events.some((event) => event.type === 'solved'),
    false,
  );

  result = step(level, goalSim, [WAIT, getEchoAction(goalLog, 4)]);
  assert.equal(result.solved, false);
  goalSim = result.sim;

  for (let move = 0; move < 4; move += 1) {
    result = step(level, goalSim, [RIGHT, getEchoAction(goalLog, 5 + move)]);
    goalSim = result.sim;
    assert.equal(result.solved, move === 3);
  }
  assert.deepEqual(goalSim.positions[0], { x: 5, y: 1 });
});

test('an exhausted echo stays on its plate and keeps the gate open indefinitely', () => {
  const level = compileTest(PLATE_GATE_MAP, { 1: { plates: ['A'] } });
  const log = Object.freeze([RIGHT, RIGHT]);
  let sim = createAttempt(level, 1);
  let result = null;

  for (let tick = 0; tick < 6; tick += 1) {
    result = step(level, sim, [WAIT, getEchoAction(log, tick)]);
    sim = result.sim;
    assert.equal(result.solved, false);
  }

  assert.equal(sim.tick, 6);
  assert.deepEqual(sim.positions, [
    { x: 1, y: 1 },
    { x: 3, y: 1 },
  ]);
  const world = deriveWorld(level, sim);
  assert.equal(world.plates.A, true);
  assert.equal(world.gates['1'], true);
  assert.equal(
    result.events.some((event) => event.type === 'plateOff'),
    false,
  );
});

test('a gate that closes under an actor lets the actor leave but blocks re-entry', () => {
  const level = compileTest(GATE_HOLD_MAP, { 1: { plates: ['A'] } });
  const echoLog = Object.freeze([RIGHT, RIGHT, WAIT, WAIT, RIGHT]);
  const playerMoves = [RIGHT, RIGHT, RIGHT, RIGHT, WAIT, RIGHT, LEFT];
  let sim = createAttempt(level, 1);
  let finalResult = null;

  for (let tick = 0; tick < playerMoves.length; tick += 1) {
    const result = step(level, sim, [
      playerMoves[tick],
      getEchoAction(echoLog, tick),
    ]);
    sim = result.sim;
    finalResult = result;

    if (tick === 3) {
      assert.deepEqual(sim.positions[0], { x: 5, y: 1 });
      assert.equal(deriveWorld(level, sim).gates['1'], true);
    }

    if (tick === 4) {
      assert.deepEqual(sim.positions[0], { x: 5, y: 1 });
      assert.equal(deriveWorld(level, sim).gates['1'], false);
      assert.ok(result.events.some((event) => event.type === 'gateClosed'));
    }
  }

  assert.equal(sim.tick, 7);
  assert.deepEqual(sim.positions[0], { x: 6, y: 1 });
  assert.equal(deriveWorld(level, sim).gates['1'], false);
  assert.equal(finalResult.events[0].type, 'blocked');
  assert.equal(finalResult.events[0].actor, 0);
  assert.equal(finalResult.events[0].gateId, '1');
  assert.equal(finalResult.events[0].action, LEFT);
});

test('multi-plate gates require every plate at once; two actors on one plate are not enough', () => {
  const level = byId('two-hands');

  let world = deriveWorld(level, {
    tick: 0,
    positions: [
      { x: 5, y: 5 },
      { x: 5, y: 5 },
    ],
    latches: {},
  });
  assert.equal(world.plates.A, false);
  assert.equal(world.plates.B, true);
  assert.equal(world.gates['1'], false);
  assert.equal(world.gates['2'], false);

  world = deriveWorld(level, {
    tick: 0,
    positions: [
      { x: 5, y: 5 },
      { x: 3, y: 1 },
    ],
    latches: {},
  });
  assert.equal(world.plates.A, true);
  assert.equal(world.plates.B, true);
  assert.equal(world.gates['1'], true);
  assert.equal(world.gates['2'], true);
});

test('switches latch for the attempt, clear on rewind, and can be triggered by echoes', () => {
  const level = compileTest(SWITCH_MAP);
  const controller = new GameController([level]);
  controller.startGame();

  playAll(controller, [RIGHT, RIGHT]);
  assert.deepEqual(controller.sim.positions[0], { x: 3, y: 1 });
  assert.equal(controller.world.latches.K, true);

  playAll(controller, [LEFT]);
  assert.deepEqual(controller.sim.positions[0], { x: 2, y: 1 });
  assert.equal(controller.world.latches.K, true, 'leaving the switch must not clear it');

  const reset = rewind(controller);
  assert.equal(reset.echoCount, 1);
  assert.equal(controller.tick, 0);
  assert.deepEqual(controller.sim.latches, { K: false });
  assert.equal(controller.world.latches.K, false);
  assert.deepEqual(controller.sim.positions, [
    { x: 1, y: 1 },
    { x: 1, y: 1 },
  ]);

  controller.handleAction(WAIT);
  assert.deepEqual(controller.sim.positions[1], { x: 2, y: 1 });
  assert.equal(controller.world.latches.K, false);

  const result = controller.handleAction(WAIT);
  assert.deepEqual(controller.sim.positions[1], { x: 3, y: 1 });
  assert.equal(controller.world.latches.K, true);
  assert.ok(
    result.events.some(
      (event) => event.type === 'latched' && event.switchId === 'K',
    ),
  );
  assert.deepEqual(controller.sim.positions[0], { x: 1, y: 1 });

  controller.handleAction(WAIT);
  assert.equal(controller.world.latches.K, true, 'latches never toggle off');
});

test('gate 3 requires both the latched switch and a held plate supplied by an echo', () => {
  const level = compileTest(SWITCH_PLATE_GATE_MAP, {
    3: { plates: ['C'], switches: ['K'] },
  });
  const controller = new GameController([level]);
  controller.startGame();

  playAll(controller, [RIGHT, RIGHT, RIGHT, RIGHT]);
  assert.deepEqual(controller.sim.positions[0], { x: 5, y: 1 });
  assert.equal(controller.world.latches.K, true);
  assert.equal(controller.world.plates.C, true);
  assert.equal(controller.world.gates['3'], true);

  rewind(controller);
  assert.equal(controller.tick, 0);
  assert.equal(controller.world.latches.K, false);
  assert.equal(controller.world.gates['3'], false);

  // Echo replays the walk across K to C. The player touches K, backs off,
  // then waits for the echo before entering the gate.
  playAll(controller, [RIGHT, RIGHT, RIGHT, LEFT]);
  assert.deepEqual(controller.sim.positions[0], { x: 3, y: 1 });
  assert.equal(controller.world.latches.K, true);
  assert.equal(controller.world.plates.C, true);
  assert.equal(controller.world.gates['3'], true);

  playAll(controller, [RIGHT, RIGHT, RIGHT, RIGHT]);
  assert.equal(controller.phase, PHASES.SOLVED);
  assert.equal(controller.tick, 8);
  assert.deepEqual(controller.sim.positions, [
    { x: 7, y: 1 },
    { x: 5, y: 1 },
  ]);
});

test('bells ring only when an actor steps onto them, not while standing on them', () => {
  const level = compileBellTest(BELL_PRACTICE_MAP);
  let sim = createAttempt(level);
  let result = step(level, sim, [UP]);

  assert.equal(result.sim.melodyProgress, 0);
  assert.deepEqual(bellEvents(result), []);

  result = step(level, result.sim, [RIGHT]);
  assert.equal(result.sim.melodyProgress, 0);
  assert.deepEqual(bellEvents(result), []);

  result = step(level, result.sim, [RIGHT]);
  assert.equal(result.sim.melodyProgress, 1);
  assert.deepEqual(bellEvents(result), [
    {
      type: 'bellRung',
      bellId: 'c',
      note: 'C',
      actor: 0,
      x: 3,
      y: 1,
      progress: 1,
    },
  ]);

  result = step(level, result.sim, [WAIT]);
  assert.equal(result.sim.melodyProgress, 1);
  assert.deepEqual(bellEvents(result), []);

  result = step(level, result.sim, [LEFT]);
  assert.equal(result.sim.melodyProgress, 1);
  assert.deepEqual(bellEvents(result), []);

  result = step(level, result.sim, [RIGHT]);
  assert.equal(result.sim.melodyProgress, 1);
  assert.equal(bellEvents(result).length, 1);
  assert.equal(bellEvents(result)[0].note, 'C');
});

test('echoes ring bells when they replay their saved moves', () => {
  const level = compileBellTest(BELL_PRACTICE_MAP);
  const log = Object.freeze([RIGHT, RIGHT]);
  let sim = createAttempt(level, 1);
  let result = step(level, sim, [WAIT, getEchoAction(log, 0)]);

  assert.equal(result.sim.melodyProgress, 0);
  assert.deepEqual(bellEvents(result), []);

  result = step(level, result.sim, [WAIT, getEchoAction(log, 1)]);
  const events = bellEvents(result);
  assert.equal(result.sim.melodyProgress, 1);
  assert.equal(events.length, 1);
  assert.equal(events[0].note, 'C');
  assert.equal(events[0].actor, 1);
});

test('the same note counts once per turn when several actors ring it together', () => {
  const level = compileBellTest(BELL_LAB_MAP, ['C', 'C']);
  const sim = createAttempt(level, 2);
  const result = step(level, sim, [WAIT, LEFT, LEFT]);

  assert.equal(result.sim.melodyProgress, 1);
  assert.equal(result.events.filter((event) => event.type === 'moved').length, 2);
  const events = bellEvents(result);
  assert.equal(events.length, 1);
  assert.equal(events[0].actor, 1);
  assert.equal(events[0].note, 'C');
});

test('simultaneous notes are checked player first, then echoes oldest to newest', () => {
  const level = compileBellTest(BELL_CROSS_MAP);
  const sim = createAttempt(level, 2);
  const result = step(level, sim, [UP, LEFT, RIGHT]);

  assert.equal(result.sim.melodyProgress, 2);
  assert.deepEqual(
    bellEvents(result).map(({ note, actor, progress }) => ({
      note,
      actor,
      progress,
    })),
    [
      { note: 'E', actor: 0, progress: 0 },
      { note: 'C', actor: 1, progress: 1 },
      { note: 'G', actor: 2, progress: 2 },
    ],
  );
});

test('wrong notes reset the melody, and a wrong C starts it again', () => {
  const level = compileBellTest(BELL_LAB_MAP);
  const controller = new GameController([level]);
  controller.startGame();

  playAll(controller, [UP]);
  assert.equal(controller.sim.melodyProgress, 0);

  playAll(controller, [DOWN, LEFT]);
  assert.equal(controller.sim.melodyProgress, 1);

  playAll(controller, [RIGHT, RIGHT, UP, UP, LEFT]);
  assert.equal(controller.sim.melodyProgress, 0);

  playAll(controller, [LEFT, DOWN, DOWN]);
  assert.equal(controller.sim.melodyProgress, 1);

  playAll(controller, [RIGHT, UP]);
  assert.equal(controller.sim.melodyProgress, 2);

  playAll(controller, [LEFT, DOWN]);
  assert.equal(controller.sim.melodyProgress, 1);

  playAll(controller, [RIGHT, UP]);
  assert.equal(controller.sim.melodyProgress, 2);

  playAll(controller, [UP]);
  assert.equal(controller.sim.melodyProgress, 3);
});

test('the melody gate opens only after C, G, E and stays open during the attempt', () => {
  const level = compileBellTest(BELL_GATE_MAP, ['C', 'G', 'E'], {
    1: { melody: true },
  });
  const controller = new GameController([level]);
  controller.startGame();

  playAll(controller, [RIGHT, RIGHT]);
  assert.equal(controller.sim.melodyProgress, 1);
  assert.equal(controller.world.gates['1'], false);

  playAll(controller, [RIGHT, RIGHT]);
  assert.equal(controller.sim.melodyProgress, 2);
  assert.equal(controller.world.gates['1'], false);

  const completed = playAll(controller, [RIGHT, RIGHT]);
  assert.equal(controller.sim.melodyProgress, 3);
  assert.equal(controller.world.gates['1'], true);
  assert.ok(
    completed.events.some(
      (event) => event.type === 'gateOpened' && event.gateId === '1',
    ),
  );

  playAll(controller, [LEFT, LEFT, RIGHT, RIGHT]);
  assert.equal(controller.sim.melodyProgress, 3);
  assert.equal(controller.world.gates['1'], true);

  playAll(controller, [RIGHT, RIGHT, RIGHT]);
  assert.equal(controller.phase, PHASES.SOLVED);
});

test('a gate that opens this turn cannot be entered until the next turn', () => {
  const level = compileLevel(
    rawTestLevel(
      ['#########', '#S..e1.T#', '#########'],
      { 1: { melody: true } },
      { melody: ['E'] },
    ),
  );
  const sim = Object.freeze({
    tick: 5,
    positions: Object.freeze([
      Object.freeze({ x: 4, y: 1 }),
      Object.freeze({ x: 3, y: 1 }),
    ]),
    latches: Object.freeze({}),
    melodyProgress: 0,
  });

  const result = step(level, sim, [RIGHT, RIGHT]);
  assert.equal(result.sim.melodyProgress, 1);
  assert.deepEqual(result.sim.positions[0], { x: 4, y: 1 });
  assert.ok(
    result.events.some(
      (event) =>
        event.type === 'blocked' && event.actor === 0 && event.gateId === '1',
    ),
  );
  assert.ok(
    result.events.some(
      (event) => event.type === 'bellRung' && event.actor === 1 && event.note === 'E',
    ),
  );
  assert.ok(
    result.events.some(
      (event) => event.type === 'gateOpened' && event.gateId === '1',
    ),
  );
  assert.equal(deriveWorld(level, result.sim).gates['1'], true);

  const next = step(level, result.sim, [RIGHT, WAIT]);
  assert.deepEqual(next.sim.positions[0], { x: 5, y: 1 });
});

test('rewind clears melody progress and closes the gate while keeping echoes', () => {
  const level = compileBellTest(BELL_GATE_MAP, ['C', 'G', 'E'], {
    1: { melody: true },
  });
  const controller = new GameController([level]);
  controller.startGame();

  playAll(controller, repeat(RIGHT, 6));
  assert.equal(controller.sim.melodyProgress, 3);
  assert.equal(controller.world.gates['1'], true);
  assert.deepEqual(controller.recording, repeat(RIGHT, 6));

  const reset = rewind(controller);
  assert.equal(reset.echoCount, 1);
  assert.equal(controller.tick, 0);
  assert.equal(controller.sim.melodyProgress, 0);
  assert.equal(controller.world.gates['1'], false);
  assert.deepEqual(controller.echoLogs, [repeat(RIGHT, 6)]);
  assert.deepEqual(controller.recording, []);

  playAll(controller, repeat(WAIT, 6));
  assert.equal(controller.sim.melodyProgress, 3);
  assert.equal(controller.world.gates['1'], true);
  assert.equal(controller.echoCount, 1);
});

test('The Echo Choir solution uses one echo and finishes on turn 14', () => {
  const controller = new GameController([byId('echo-choir')]);
  controller.startGame();
  assert.equal(controller.level.id, 'echo-choir');

  playAll(controller, ECHO_CHOIR_TO_C);
  assert.deepEqual(controller.sim.positions[0], { x: 7, y: 1 });
  assert.equal(controller.sim.melodyProgress, 1);

  const reset = rewind(controller);
  assert.equal(reset.echoCount, 1);
  assert.equal(controller.tick, 0);
  assert.equal(controller.sim.melodyProgress, 0);
  assert.equal(controller.world.gates['1'], false);

  const finish = playAll(controller, ECHO_CHOIR_SOLVE);
  assert.equal(finish.solved, true);
  assert.equal(controller.phase, PHASES.SOLVED);
  assert.equal(controller.tick, 14);
  assert.equal(controller.sim.melodyProgress, 3);
  assert.equal(controller.world.gates['1'], true);
  assert.deepEqual(controller.sim.positions, [
    { x: 10, y: 1 },
    { x: 7, y: 1 },
  ]);
});

test('the Echo Choir corridor cannot be solved by the player alone', () => {
  assert.equal(playerAloneCanSolve(byId('echo-choir')), false);
});

test('Level 1 reference solution completes on tick 16 and unlocks the next level', () => {
  const controller = new GameController(ORIGINAL_FOUR);
  controller.startGame();
  assert.equal(controller.level.id, 'first-echo');

  playAll(controller, L1_TO_PLATE);
  assert.deepEqual(controller.recording, L1_TO_PLATE);
  let reset = rewind(controller);
  assert.equal(reset.echoCount, 1);
  assert.equal(controller.tick, 0);
  assert.deepEqual(controller.echoLogs, [L1_TO_PLATE]);
  assert.ok(Object.isFrozen(controller.echoLogs[0]));

  playAll(controller, L1_SOLVE);
  assert.equal(controller.phase, PHASES.SOLVED);
  assert.equal(controller.tick, 16);
  assert.deepEqual(controller.sim.positions, [
    { x: 11, y: 7 },
    { x: 3, y: 1 },
  ]);
  assert.deepEqual(controller.world, {
    plates: { A: true },
    latches: {},
    gates: { 1: true },
  });

  const ignoredAction = controller.handleAction(RIGHT);
  assert.equal(ignoredAction.accepted, false);
  assert.equal(ignoredAction.reason, 'not-playing');
  assert.equal(controller.resetTimeline().accepted, false);
  assert.equal(controller.tick, 16);

  const next = controller.nextLevel();
  assert.equal(next.accepted, true);
  assert.equal(next.complete, false);
  assert.equal(controller.phase, PHASES.PLAYING);
  assert.equal(controller.levelIndex, 1);
  assert.equal(controller.tick, 0);
  assert.equal(controller.echoCount, 0);
  assert.deepEqual(controller.recording, []);
});

test('Level 2 reference solution requires two echoes and completes on tick 16', () => {
  const controller = new GameController([byId('two-hands')]);
  controller.startGame();
  assert.equal(controller.level.id, 'two-hands');

  playAll(controller, L1_TO_PLATE);
  rewind(controller);

  const atPlateB = playAll(controller, L2_TO_B);
  assert.equal(atPlateB.solved, false);
  assert.equal(controller.phase, PHASES.PLAYING);
  assert.equal(controller.tick, 10);
  assert.deepEqual(controller.sim.positions[0], { x: 5, y: 5 });
  assert.deepEqual(controller.world.plates, { A: true, B: true });
  assert.deepEqual(controller.world.gates, { 1: true, 2: true });

  rewind(controller);
  assert.equal(controller.echoCount, 2);

  playAll(controller, L2_SOLVE);
  assert.equal(controller.phase, PHASES.SOLVED);
  assert.equal(controller.tick, 16);
  assert.deepEqual(controller.sim.positions, [
    { x: 9, y: 7 },
    { x: 3, y: 1 },
    { x: 5, y: 5 },
  ]);
  assert.deepEqual(controller.echoLogs.map((log) => log.length), [2, 10]);
  assert.deepEqual(controller.world.plates, { A: true, B: true });
  assert.deepEqual(controller.world.gates, { 1: true, 2: true });

  const next = controller.nextLevel();
  assert.equal(next.accepted, true);
  assert.equal(next.complete, true);
  assert.equal(controller.phase, PHASES.COMPLETE);
});

test('Level 3 reference solution needs three echoes and completes on tick 31', () => {
  const controller = new GameController([byId('lantern-grove')]);
  controller.startGame();
  assert.equal(controller.level.id, 'lantern-grove');

  playAll(controller, [UP, UP]);
  rewind(controller);

  playAll(controller, L3_TO_B);
  assert.equal(controller.phase, PHASES.PLAYING);
  // At B the player holds plate B while Echo 1 holds A, so gates 1 and 2 are
  // open; the grove gate still needs both C and the lantern switch.
  assert.deepEqual(controller.world.gates, { 1: true, 2: true, 3: false });
  rewind(controller);
  assert.deepEqual(controller.echoLogs.map((log) => log.length), [2, 10]);

  const atC = playAll(controller, L3_TO_C);
  assert.equal(atC.solved, false);
  assert.equal(controller.phase, PHASES.PLAYING);
  assert.equal(controller.tick, 25);
  assert.deepEqual(controller.sim.positions, [
    { x: 11, y: 6 },
    { x: 2, y: 6 },
    { x: 6, y: 2 },
  ]);
  assert.deepEqual(controller.world.plates, { A: true, B: true, C: true });
  assert.deepEqual(controller.world.latches, { K: true });
  assert.deepEqual(controller.world.gates, { 1: true, 2: true, 3: true });

  rewind(controller);
  assert.equal(controller.echoCount, 3);
  assert.equal(controller.tick, 0);
  assert.deepEqual(controller.sim.latches, { K: false });

  playAll(controller, L3_SOLVE);
  assert.equal(controller.phase, PHASES.SOLVED);
  assert.equal(controller.tick, 31);
  assert.deepEqual(controller.sim.positions, [
    { x: 6, y: 7 },
    { x: 2, y: 6 },
    { x: 6, y: 2 },
    { x: 11, y: 6 },
  ]);
  assert.deepEqual(controller.echoLogs.map((log) => log.length), [2, 10, 25]);
  assert.deepEqual(controller.world.plates, { A: true, B: true, C: true });
  assert.deepEqual(controller.world.latches, { K: true });
  assert.deepEqual(controller.world.gates, { 1: true, 2: true, 3: true });
});

test('extra junk echoes do not block or invalidate the Level 1 solution', () => {
  const controller = new GameController([LEVELS[0]]);
  controller.startGame();

  // Third Down bumps the wall; all three commands still consume turns.
  playAll(controller, [DOWN, DOWN, DOWN]);
  assert.equal(controller.tick, 3);
  rewind(controller);

  playAll(controller, L1_TO_PLATE);
  rewind(controller);
  assert.equal(controller.echoCount, 2);
  assert.deepEqual(controller.echoLogs.map((log) => log.length), [3, 2]);

  playAll(controller, L1_SOLVE);
  assert.equal(controller.phase, PHASES.SOLVED);
  assert.equal(controller.tick, 16);
  assert.deepEqual(controller.sim.positions[0], { x: 11, y: 7 });
  assert.deepEqual(controller.sim.positions[1], { x: 1, y: 3 });
  assert.deepEqual(controller.sim.positions[2], { x: 3, y: 1 });
});

test('campaign flow: completion, replay, reset guards, and defensive getters', () => {
  const controller = new GameController(ORIGINAL_FOUR);
  controller.startGame();

  playAll(controller, L1_TO_PLATE);
  rewind(controller);
  playAll(controller, L1_SOLVE);
  assert.equal(controller.nextLevel().complete, false);
  assert.equal(controller.levelIndex, 1);

  playAll(controller, L1_TO_PLATE);
  rewind(controller);
  playAll(controller, L2_TO_B);
  rewind(controller);
  playAll(controller, L2_SOLVE);
  assert.equal(controller.nextLevel().complete, false);
  assert.equal(controller.levelIndex, 2);

  playAll(controller, [UP, UP]);
  rewind(controller);
  playAll(controller, L3_TO_B);
  rewind(controller);
  playAll(controller, L3_TO_C);
  rewind(controller);
  playAll(controller, L3_SOLVE);
  assert.equal(controller.nextLevel().complete, false);
  assert.equal(controller.levelIndex, 3);

  playAll(controller, ECHO_CHOIR_TO_C);
  rewind(controller);
  playAll(controller, ECHO_CHOIR_SOLVE);
  assert.equal(controller.phase, PHASES.SOLVED);

  const done = controller.nextLevel();
  assert.equal(done.accepted, true);
  assert.equal(done.complete, true);
  assert.equal(controller.phase, PHASES.COMPLETE);
  const afterDone = controller.nextLevel();
  assert.equal(afterDone.accepted, false);
  assert.equal(afterDone.reason, 'not-solved');

  controller.startGame();
  assert.equal(controller.phase, PHASES.PLAYING);
  assert.equal(controller.levelIndex, 0);
  assert.equal(controller.echoCount, 0);
  assert.equal(controller.tick, 0);
  assert.deepEqual(controller.recording, []);

  assert.equal(controller.resetTimeline().reason, 'empty-recording');
  assert.equal(controller.echoCount, 0);

  playAll(controller, [RIGHT, RIGHT]);
  rewind(controller);

  const logsCopy = controller.echoLogs;
  logsCopy.push([UP]);
  assert.equal(controller.echoCount, 1, 'echoLogs getter must not expose internal history');

  const recordingCopy = controller.recording;
  recordingCopy.push(UP);
  assert.deepEqual(controller.recording, []);

  const simRef = controller.sim;
  assert.ok(Object.isFrozen(simRef));
  assert.ok(Object.isFrozen(simRef.positions));
  assert.ok(Object.isFrozen(controller.world));
});

test('pause, resume, restart room, level select, and return to title keep state coherent', () => {
  const controller = new GameController(ORIGINAL_FOUR);
  controller.startGame();

  playAll(controller, [RIGHT, RIGHT]);
  rewind(controller);
  playAll(controller, [RIGHT]);

  const frozen = JSON.stringify({
    sim: controller.sim,
    world: controller.world,
    recording: controller.recording,
    echoLogs: controller.echoLogs,
    tick: controller.tick,
  });

  const paused = controller.pause();
  assert.equal(paused.accepted, true);
  assert.equal(controller.phase, PHASES.PAUSED);
  assert.equal(controller.handleAction(RIGHT).accepted, false);
  assert.equal(controller.resetTimeline().accepted, false);
  assert.equal(controller.nextLevel().accepted, false);
  assert.equal(controller.pause().accepted, false);
  assert.equal(
    JSON.stringify({
      sim: controller.sim,
      world: controller.world,
      recording: controller.recording,
      echoLogs: controller.echoLogs,
      tick: controller.tick,
    }),
    frozen,
    'pausing or submitting inputs while paused must not change simulation state',
  );

  const resumed = controller.setPaused(false);
  assert.equal(resumed.accepted, true);
  assert.equal(controller.phase, PHASES.PLAYING);
  assert.equal(controller.resume().accepted, false);

  const moved = controller.handleAction(RIGHT);
  assert.equal(moved.accepted, true);
  assert.equal(controller.tick, 2);

  assert.equal(controller.pause().accepted, true);
  const restarted = controller.restartRoom();
  assert.equal(restarted.accepted, true);
  assert.equal(controller.phase, PHASES.PLAYING);
  assert.equal(controller.levelIndex, 0);
  assert.equal(controller.tick, 0);
  assert.equal(controller.echoCount, 0);
  assert.deepEqual(controller.recording, []);
  assert.deepEqual(controller.sim.positions, [{ x: 1, y: 1 }]);

  const selected = controller.selectLevel(2);
  assert.equal(selected.accepted, true);
  assert.deepEqual(selected.events[0], {
    type: 'levelStarted',
    levelIndex: 2,
    levelId: 'lantern-grove',
  });
  assert.equal(controller.level.id, 'lantern-grove');
  assert.equal(controller.phase, PHASES.PLAYING);
  assert.equal(controller.tick, 0);
  assert.equal(controller.echoCount, 0);
  assert.equal(controller.resetTimeline().reason, 'empty-recording');
  assert.throws(() => controller.selectLevel(4), /out of range/);
  assert.throws(() => controller.selectLevel(1.5), /integer/);

  playAll(controller, [UP, UP]);
  rewind(controller);
  playAll(controller, L3_TO_B);
  rewind(controller);
  playAll(controller, L3_TO_C);
  rewind(controller);
  playAll(controller, L3_SOLVE);
  assert.equal(controller.phase, PHASES.SOLVED);

  const replay = controller.restartRoom();
  assert.equal(replay.accepted, true);
  assert.equal(controller.phase, PHASES.PLAYING);
  assert.equal(controller.level.id, 'lantern-grove');
  assert.equal(controller.tick, 0);
  assert.equal(controller.echoCount, 0);

  playAll(controller, [UP]);
  const title = controller.returnToTitle();
  assert.equal(title.accepted, true);
  assert.equal(controller.phase, PHASES.TITLE);
  assert.equal(controller.levelIndex, 0);
  assert.equal(controller.tick, 0);
  assert.equal(controller.echoCount, 0);
  assert.equal(controller.restartRoom().accepted, false);
});

test('identical command scripts produce identical state histories', () => {
  const RESET = 'RESET';
  const script = [
    RIGHT,
    RIGHT,
    RESET,
    ...L2_TO_B,
    RESET,
    ...L2_SOLVE,
  ];

  const run = () => {
    const controller = new GameController([byId('two-hands')]);
    controller.startGame();
    const history = [];

    for (const command of script) {
      if (command === RESET) {
        controller.resetTimeline();
      } else {
        controller.handleAction(command);
      }
      history.push(
        JSON.stringify({
          phase: controller.phase,
          tick: controller.tick,
          sim: controller.sim,
          world: controller.world,
          recording: controller.recording,
          echoLogs: controller.echoLogs,
        }),
      );
    }

    return history;
  };

  const first = run();
  const second = run();
  assert.equal(first.length, script.length);
  assert.deepEqual(first, second);
  assert.equal(JSON.parse(first.at(-1)).phase, PHASES.SOLVED);
});
