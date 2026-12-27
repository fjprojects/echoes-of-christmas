import { ACTIONS, ACTION_DELTAS, isAction } from './actions.js';

const TILE = Object.freeze({
  WALL: '#',
  FLOOR: '.',
  SPAWN: 'S',
  GOAL: 'T',
  SWITCH: 'K',
});

const GATE_TILE = /^[0-9]$/;
const PLATE_TILE = /^[A-Z]$/;
const BELL_TILE = /^[a-g]$/;

function tileKey(x, y) {
  return `${x},${y}`;
}

function compareIds(a, b) {
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readRequirementList(value, { kind, gateId, knownIds, levelId }) {
  if (value === undefined) return [];

  if (!Array.isArray(value)) {
    throw new Error(
      `Level "${levelId}": gate "${gateId}" has a non-array ${kind} requirement list.`,
    );
  }

  const seen = new Set();
  const requirements = [];

  for (const id of value) {
    if (typeof id !== 'string' || !knownIds.has(id)) {
      throw new Error(
        `Level "${levelId}": gate "${gateId}" references unknown ${kind} "${String(id)}".`,
      );
    }
    if (seen.has(id)) {
      throw new Error(
        `Level "${levelId}": gate "${gateId}" lists ${kind} "${id}" more than once.`,
      );
    }
    seen.add(id);
    requirements.push(id);
  }

  return Object.freeze(requirements);
}

function readMelody(value, { knownNotes, levelId }) {
  if (value === undefined) return Object.freeze([]);

  if (!Array.isArray(value)) {
    throw new Error(
      `Level "${levelId}" melody must be an array of bell notes.`,
    );
  }

  const melody = [];
  for (const note of value) {
    if (typeof note !== 'string' || !knownNotes.has(note)) {
      throw new Error(
        `Level "${levelId}" melody references unknown bell note "${String(note)}".`,
      );
    }
    melody.push(note);
  }

  return Object.freeze(melody);
}

/**
 * Validates a raw level and compiles its ASCII map into lookup-friendly data.
 *
 * Map legend:
 *   #  wall              .  floor
 *   S  spawn (one)       T  objective tree (one)
 *   A-Z pressure plates  K  latch switch (one per map)
 *   a-g musical bells    0-9 gates
 *
 * Every non-wall tile is walkable unless a closed gate occupies it. The outer
 * border must be walls, which keeps accidental map leaks easy to spot.
 */
export const MAX_LIVES = 5;

export function getHazardState(hazards = [], tick = 0) {
  if (!Array.isArray(hazards) || hazards.length === 0) return [];
  const t = Math.max(0, Number(tick) || 0);
  return hazards.map((h) => {
    const path = h.path;
    const len = path.length;
    const interval = Math.max(1, h.stepInterval || 2);
    const phase = h.phase || 0;
    const moveCount = Math.floor((t + phase) / interval);
    const idx = ((moveCount % len) + len) % len;
    const nextMoveCount = Math.floor((t + 1 + phase) / interval);
    const nextIdx = ((nextMoveCount % len) + len) % len;
    return {
      id: h.id,
      x: path[idx].x,
      y: path[idx].y,
      nextX: path[nextIdx].x,
      nextY: path[nextIdx].y,
      willMoveNextTurn: nextMoveCount > moveCount && nextIdx !== idx,
      stepInterval: interval,
    };
  });
}

function readHazards(rawHazards, { walkable, rows, cols, levelId }) {
  if (rawHazards === undefined) return Object.freeze([]);
  if (!Array.isArray(rawHazards)) {
    throw new Error(`Level "${levelId}" hazards must be an array.`);
  }
  const compiled = rawHazards.map((h, i) => {
    if (!isPlainObject(h) || !Array.isArray(h.path) || h.path.length < 2) {
      throw new Error(`Level "${levelId}" hazard #${i} needs a path of at least 2 tiles.`);
    }
    const path = h.path.map((pt) => {
      const x = Number(pt?.x);
      const y = Number(pt?.y);
      if (!Number.isInteger(x) || !Number.isInteger(y) || y < 0 || y >= rows || x < 0 || x >= cols || !walkable[y][x]) {
        throw new Error(`Level "${levelId}" hazard "${h.id || i}" has non-walkable tile (${x},${y}).`);
      }
      return Object.freeze({ x, y });
    });
    return Object.freeze({
      id: String(h.id || `ice-${i + 1}`),
      path: Object.freeze(path),
      stepInterval: Math.max(1, Number(h.stepInterval) || 2),
      phase: Number.isInteger(h.phase) ? h.phase : 0,
    });
  });
  return Object.freeze(compiled);
}

export function compileLevel(rawLevel) {
  if (!isPlainObject(rawLevel)) {
    throw new Error('Level definition must be an object.');
  }
  if (typeof rawLevel.id !== 'string' || rawLevel.id.length === 0) {
    throw new Error('Level definition needs a non-empty string id.');
  }
  if (typeof rawLevel.title !== 'string' || rawLevel.title.length === 0) {
    throw new Error(`Level "${rawLevel.id}" needs a non-empty string title.`);
  }

  const levelId = rawLevel.id;

  for (const field of ['objective', 'hint']) {
    if (rawLevel[field] !== undefined && typeof rawLevel[field] !== 'string') {
      throw new Error(`Level "${levelId}" has a non-string ${field}.`);
    }
  }

  const map = rawLevel.map;
  if (!Array.isArray(map) || map.length === 0) {
    throw new Error(`Level "${levelId}" needs a non-empty map array.`);
  }

  const rows = map.length;
  if (rows < 3) {
    throw new Error(`Level "${levelId}" map must have at least 3 rows.`);
  }
  if (typeof map[0] !== 'string' || map[0].length < 3) {
    throw new Error(`Level "${levelId}" map rows must have at least 3 columns.`);
  }

  const cols = map[0].length;
  for (let y = 0; y < rows; y += 1) {
    if (typeof map[y] !== 'string' || map[y].length !== cols) {
      throw new Error(
        `Level "${levelId}" map must be rectangular; row ${y} should have ${cols} columns.`,
      );
    }
  }

  const walkable = [];
  const plates = [];
  const bells = [];
  const switches = [];
  const gateTiles = [];
  const plateIds = new Set();
  const bellIds = new Set();
  const gateIds = new Set();
  let spawn = null;
  let goal = null;
  let switchSeen = false;

  for (let y = 0; y < rows; y += 1) {
    const row = map[y];
    const walkableRow = [];

    for (let x = 0; x < cols; x += 1) {
      const char = row[x];
      const isBorder = x === 0 || y === 0 || x === cols - 1 || y === rows - 1;

      if (isBorder) {
        if (char !== TILE.WALL) {
          throw new Error(
            `Level "${levelId}" must be enclosed by walls; border tile (${x},${y}) is "${char}".`,
          );
        }
        walkableRow.push(false);
        continue;
      }

      if (char === TILE.WALL) {
        walkableRow.push(false);
        continue;
      }

      walkableRow.push(true);

      if (char === TILE.FLOOR) {
        continue;
      }

      if (char === TILE.SPAWN) {
        if (spawn !== null) {
          throw new Error(`Level "${levelId}" has more than one spawn tile.`);
        }
        spawn = Object.freeze({ x, y });
        continue;
      }

      if (char === TILE.GOAL) {
        if (goal !== null) {
          throw new Error(`Level "${levelId}" has more than one goal tile.`);
        }
        goal = Object.freeze({ x, y });
        continue;
      }

      if (char === TILE.SWITCH) {
        if (switchSeen) {
          throw new Error(
            `Level "${levelId}" has more than one switch; only the single "K" switch is supported.`,
          );
        }
        switchSeen = true;
        switches.push(Object.freeze({ id: char, x, y }));
        continue;
      }

      if (GATE_TILE.test(char)) {
        if (gateIds.has(char)) {
          throw new Error(`Level "${levelId}" has more than one gate "${char}".`);
        }
        gateIds.add(char);
        gateTiles.push({ id: char, x, y });
        continue;
      }

      if (PLATE_TILE.test(char)) {
        if (plateIds.has(char)) {
          throw new Error(`Level "${levelId}" has more than one plate "${char}".`);
        }
        plateIds.add(char);
        plates.push(Object.freeze({ id: char, x, y }));
        continue;
      }

      if (BELL_TILE.test(char)) {
        if (bellIds.has(char)) {
          throw new Error(`Level "${levelId}" has more than one bell "${char}".`);
        }
        bellIds.add(char);
        bells.push(
          Object.freeze({ id: char, note: char.toUpperCase(), x, y }),
        );
        continue;
      }

      throw new Error(
        `Level "${levelId}" has unsupported tile "${char}" at (${x},${y}).`,
      );
    }

    walkable.push(Object.freeze(walkableRow));
  }

  if (spawn === null) {
    throw new Error(`Level "${levelId}" is missing a spawn tile "S".`);
  }
  if (goal === null) {
    throw new Error(`Level "${levelId}" is missing a goal tile "T".`);
  }

  // Compile lists in a canonical ID order rather than map scan order so that
  // events, derived objects, and UI listings stay predictable (A, B, C / 1, 2).
  plates.sort(compareIds);
  bells.sort(compareIds);
  gateTiles.sort(compareIds);

  const melody = readMelody(rawLevel.melody, {
    knownNotes: new Set(bells.map((bell) => bell.note)),
    levelId,
  });

  const gateRules = rawLevel.gateRules ?? {};
  if (!isPlainObject(gateRules)) {
    throw new Error(`Level "${levelId}" gateRules must be an object.`);
  }

  for (const gateId of Object.keys(gateRules)) {
    if (!gateIds.has(gateId)) {
      throw new Error(
        `Level "${levelId}" has a gate rule for missing gate "${gateId}".`,
      );
    }
  }

  const switchIds = new Set(switches.map((entry) => entry.id));
  const gates = [];

  for (const gateTile of gateTiles) {
    const rule = gateRules[gateTile.id];
    if (!isPlainObject(rule)) {
      throw new Error(
        `Level "${levelId}": gate "${gateTile.id}" needs a gateRules entry.`,
      );
    }

    const requiresPlates = readRequirementList(rule.plates, {
      kind: 'plate',
      gateId: gateTile.id,
      knownIds: plateIds,
      levelId,
    });
    const requiresSwitches = readRequirementList(rule.switches, {
      kind: 'switch',
      gateId: gateTile.id,
      knownIds: switchIds,
      levelId,
    });
    if (rule.melody !== undefined && typeof rule.melody !== 'boolean') {
      throw new Error(
        `Level "${levelId}": gate "${gateTile.id}" melody requirement must be true or false.`,
      );
    }
    const requiresMelody = rule.melody === true;
    if (requiresMelody && melody.length === 0) {
      throw new Error(
        `Level "${levelId}": gate "${gateTile.id}" requires a melody, but the level has no melody.`,
      );
    }

    if (
      requiresPlates.length === 0 &&
      requiresSwitches.length === 0 &&
      !requiresMelody
    ) {
      throw new Error(
        `Level "${levelId}": gate "${gateTile.id}" must require at least one plate, switch, or melody.`,
      );
    }

    gates.push(
      Object.freeze({
        id: gateTile.id,
        x: gateTile.x,
        y: gateTile.y,
        requiresPlates,
        requiresSwitches,
        requiresMelody,
      }),
    );
  }

  const plateAt = new Map();
  for (const plate of plates) {
    plateAt.set(tileKey(plate.x, plate.y), plate.id);
  }

  const switchAt = new Map();
  for (const entry of switches) {
    switchAt.set(tileKey(entry.x, entry.y), entry.id);
  }

  const bellAt = new Map();
  for (const bell of bells) {
    bellAt.set(tileKey(bell.x, bell.y), bell);
  }

  const gateAt = new Map();
  for (const gate of gates) {
    gateAt.set(tileKey(gate.x, gate.y), gate.id);
  }

  const hazards = readHazards(rawLevel.hazards, {
    walkable,
    rows,
    cols,
    levelId,
  });

  return Object.freeze({
    id: levelId,
    number: rawLevel.number ?? null,
    title: rawLevel.title,
    objective: rawLevel.objective ?? '',
    hint: rawLevel.hint ?? '',
    cols,
    rows,
    walkable: Object.freeze(walkable),
    spawn,
    goal,
    plates: Object.freeze(plates),
    bells: Object.freeze(bells),
    switches: Object.freeze(switches),
    gates: Object.freeze(gates),
    melody,
    hazards,
    plateAt,
    bellAt,
    switchAt,
    gateAt,
  });
}

/**
 * Creates the initial state of one attempt.
 *
 * Index 0 is always the player. Indices 1..echoCount are echoes; all actors
 * start together on the spawn tile and never block one another.
 */
export function createAttempt(level, echoCount = 0, lives = MAX_LIVES) {
  if (!Number.isInteger(echoCount) || echoCount < 0) {
    throw new RangeError('echoCount must be a non-negative integer.');
  }

  const positions = Array.from({ length: echoCount + 1 }, () =>
    Object.freeze({ x: level.spawn.x, y: level.spawn.y }),
  );

  const latches = {};
  for (const entry of level.switches) {
    latches[entry.id] = false;
  }

  const safeLives = Math.max(0, Math.min(MAX_LIVES, Number.isInteger(lives) ? lives : MAX_LIVES));

  return Object.freeze({
    tick: 0,
    positions: Object.freeze(positions),
    latches: Object.freeze(latches),
    melodyProgress: 0,
    lives: safeLives,
    maxLives: MAX_LIVES,
    lastSafePos: Object.freeze({ x: level.spawn.x, y: level.spawn.y }),
  });
}

/**
 * Returns an echo's intent at a tick. Exhausted echoes wait forever, which is
 * what keeps them on pressure plates after their recordings finish.
 */
export function getEchoAction(log, tick) {
  if (!Array.isArray(log)) {
    throw new TypeError('Echo log must be an array of actions.');
  }
  if (!Number.isInteger(tick) || tick < 0) {
    throw new RangeError('tick must be a non-negative integer.');
  }
  return tick < log.length ? log[tick] : ACTIONS.WAIT;
}

/**
 * Derives every plate, latch, and gate value from positions, latches, and
 * melody progress. Gates are a pure function of their requirements.
 */
export function deriveWorld(level, sim) {
  const occupied = new Set();
  for (const position of sim.positions) {
    occupied.add(tileKey(position.x, position.y));
  }

  const plates = {};
  for (const plate of level.plates) {
    plates[plate.id] = occupied.has(tileKey(plate.x, plate.y));
  }

  const latches = {};
  for (const entry of level.switches) {
    latches[entry.id] = sim.latches[entry.id] === true;
  }

  const melodyProgress = sim.melodyProgress ?? 0;
  const melodyComplete =
    level.melody.length > 0 && melodyProgress >= level.melody.length;

  const gates = {};
  for (const gate of level.gates) {
    gates[gate.id] =
      gate.requiresPlates.every((id) => plates[id] === true) &&
      gate.requiresSwitches.every((id) => latches[id] === true) &&
      (gate.requiresMelody !== true || melodyComplete);
  }

  return Object.freeze({
    plates: Object.freeze(plates),
    latches: Object.freeze(latches),
    gates: Object.freeze(gates),
  });
}

function assertSimState(sim) {
  if (!isPlainObject(sim)) {
    throw new TypeError('Simulation state must be an object.');
  }
  if (!Number.isInteger(sim.tick) || sim.tick < 0) {
    throw new TypeError('Simulation tick must be a non-negative integer.');
  }
  if (!Array.isArray(sim.positions) || sim.positions.length === 0) {
    throw new TypeError('Simulation state needs at least a player position.');
  }
  for (const position of sim.positions) {
    if (
      !position ||
      !Number.isInteger(position.x) ||
      !Number.isInteger(position.y)
    ) {
      throw new TypeError('Every actor position must have integer coordinates.');
    }
  }
  if (!isPlainObject(sim.latches)) {
    throw new TypeError('Simulation latches must be an object.');
  }
  if (!Number.isInteger(sim.melodyProgress) || sim.melodyProgress < 0) {
    throw new TypeError('Simulation melody progress must be a non-negative integer.');
  }
}

/**
 * Advances one deterministic tick.
 *
 * Gate checks use the world derived from the state at the START of the tick.
 * All intents then resolve against that same snapshot, positions commit
 * together, bells ring in actor order, switches latch, and the resulting world
 * becomes visible next tick.
 *
 * @param {object} level compiled level
 * @param {object} sim current simulation state
 * @param {string[]} intents one action per actor: [player, ...echoes]
 * @returns {{ sim: object, events: object[], solved: boolean }}
 */
export function step(level, sim, intents) {
  assertSimState(sim);

  if (!Array.isArray(intents)) {
    throw new TypeError('intents must be an array.');
  }
  if (intents.length !== sim.positions.length) {
    throw new RangeError(
      `Expected ${sim.positions.length} intents, received ${intents.length}.`,
    );
  }
  for (let actor = 0; actor < intents.length; actor += 1) {
    if (!isAction(intents[actor])) {
      throw new TypeError(
        `Unknown action for actor ${actor}: ${String(intents[actor])}`,
      );
    }
  }

  const beforeWorld = deriveWorld(level, sim);
  const events = [];
  const nextPositions = [];
  const bellEntries = [];

  for (let actor = 0; actor < sim.positions.length; actor += 1) {
    const position = sim.positions[actor];
    const action = intents[actor];

    if (action === ACTIONS.WAIT) {
      nextPositions.push(Object.freeze({ x: position.x, y: position.y }));
      continue;
    }

    const delta = ACTION_DELTAS[action];
    const tx = position.x + delta.dx;
    const ty = position.y + delta.dy;
    const inBounds =
      tx >= 0 && ty >= 0 && tx < level.cols && ty < level.rows;

    if (!inBounds || !level.walkable[ty][tx]) {
      events.push({
        type: 'blocked',
        actor,
        action,
        at: { x: position.x, y: position.y },
        gateId: null,
      });
      nextPositions.push(Object.freeze({ x: position.x, y: position.y }));
      continue;
    }

    const gateId = level.gateAt.get(tileKey(tx, ty));
    if (gateId !== undefined && beforeWorld.gates[gateId] !== true) {
      events.push({
        type: 'blocked',
        actor,
        action,
        at: { x: position.x, y: position.y },
        gateId,
      });
      nextPositions.push(Object.freeze({ x: position.x, y: position.y }));
      continue;
    }

    events.push({
      type: 'moved',
      actor,
      action,
      from: { x: position.x, y: position.y },
      to: { x: tx, y: ty },
    });
    nextPositions.push(Object.freeze({ x: tx, y: ty }));

    const bell = level.bellAt.get(tileKey(tx, ty));
    if (bell !== undefined) {
      bellEntries.push({ bell, actor });
    }
  }

  // Bells are checked in actor order. The same note counts only once per tick,
  // even if several actors step onto it together.
  const seenNotes = new Set();
  const uniqueBellEntries = [];
  for (const entry of bellEntries) {
    if (seenNotes.has(entry.bell.note)) continue;
    seenNotes.add(entry.bell.note);
    uniqueBellEntries.push(entry);
  }

  let nextMelodyProgress = sim.melodyProgress;
  for (const { bell, actor } of uniqueBellEntries) {
    if (nextMelodyProgress < level.melody.length) {
      if (bell.note === level.melody[nextMelodyProgress]) {
        nextMelodyProgress += 1;
      } else if (bell.note === level.melody[0]) {
        nextMelodyProgress = 1;
      } else {
        nextMelodyProgress = 0;
      }
    }

    events.push({
      type: 'bellRung',
      bellId: bell.id,
      note: bell.note,
      actor,
      x: bell.x,
      y: bell.y,
      progress: nextMelodyProgress,
    });
  }

  // Copy only canonical switches, then latch any switch newly occupied by
  // at least one actor after movement. Latches never clear during an attempt.
  const nextLatches = {};
  for (const entry of level.switches) {
    nextLatches[entry.id] = sim.latches[entry.id] === true;
  }

  const newlyLatched = [];
  for (const entry of level.switches) {
    if (nextLatches[entry.id] === true) continue;
    const occupied = nextPositions.some(
      (position) => position.x === entry.x && position.y === entry.y,
    );
    if (occupied) {
      nextLatches[entry.id] = true;
      newlyLatched.push(entry.id);
    }
  }

  let nextLives = Number.isInteger(sim.lives) ? sim.lives : MAX_LIVES;
  let nextLastSafePos = sim.lastSafePos || Object.freeze({ x: level.spawn.x, y: level.spawn.y });
  let hitHazard = null;

  if (Array.isArray(level.hazards) && level.hazards.length > 0) {
    const hazardsAfter = getHazardState(level.hazards, sim.tick + 1);
    const playerPos = nextPositions[0];
    hitHazard = hazardsAfter.find((h) => h.x === playerPos.x && h.y === playerPos.y) || null;
    if (hitHazard) {
      nextLives = Math.max(0, nextLives - 1);
      nextPositions[0] = nextLastSafePos;
      events.push({
        type: 'hazardHit',
        hazardId: hitHazard.id,
        x: hitHazard.x,
        y: hitHazard.y,
        lives: nextLives,
      });
    } else {
      nextLastSafePos = Object.freeze({ x: playerPos.x, y: playerPos.y });
    }
  }

  const nextSim = Object.freeze({
    tick: sim.tick + 1,
    positions: Object.freeze(nextPositions),
    latches: Object.freeze(nextLatches),
    melodyProgress: nextMelodyProgress,
    lives: nextLives,
    maxLives: MAX_LIVES,
    lastSafePos: nextLastSafePos,
  });
  const afterWorld = deriveWorld(level, nextSim);

  for (const plate of level.plates) {
    const before = beforeWorld.plates[plate.id] === true;
    const after = afterWorld.plates[plate.id] === true;
    if (!before && after) {
      events.push({ type: 'plateOn', plateId: plate.id });
    } else if (before && !after) {
      events.push({ type: 'plateOff', plateId: plate.id });
    }
  }

  for (const switchId of newlyLatched) {
    events.push({ type: 'latched', switchId });
  }

  for (const gate of level.gates) {
    const before = beforeWorld.gates[gate.id] === true;
    const after = afterWorld.gates[gate.id] === true;
    if (!before && after) {
      events.push({ type: 'gateOpened', gateId: gate.id });
    } else if (before && !after) {
      events.push({ type: 'gateClosed', gateId: gate.id });
    }
  }

  const player = nextSim.positions[0];
  const solved = !hitHazard && nextLives > 0 && player.x === level.goal.x && player.y === level.goal.y;
  if (solved) {
    events.push({ type: 'solved' });
  }

  return { sim: nextSim, events, solved };
}
