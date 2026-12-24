import { compileLevel } from './simulation.js';

/**
 * Raw authored levels. Maps are the single source of truth for positions;
 * gate wiring lives beside them in gateRules.
 */
function defineLevel(level) {
  const gateRules = {};
  for (const [gateId, rule] of Object.entries(level.gateRules)) {
    const gateRule = {
      plates: Object.freeze([...(rule.plates ?? [])]),
      switches: Object.freeze([...(rule.switches ?? [])]),
    };
    if (rule.melody !== undefined) gateRule.melody = rule.melody;
    gateRules[gateId] = Object.freeze(gateRule);
  }

  const melody = Array.isArray(level.melody)
    ? Object.freeze([...level.melody])
    : level.melody;

  return Object.freeze({
    ...level,
    ...(melody !== undefined ? { melody } : {}),
    map: Object.freeze([...level.map]),
    gateRules: Object.freeze(gateRules),
  });
}

export const RAW_LEVELS = Object.freeze([
  defineLevel({
    id: 'first-echo',
    number: 1,
    title: 'The First Echo',
    objective: 'Reach the Christmas tree beyond the gate.',
    hint: 'A plate holds its gate open only while someone stands on it. Rewind on the plate to leave an echo behind.',
    map: [
      '#############',
      '#S.A........#',
      '#...........#',
      '#...........#',
      '######1######',
      '#...........#',
      '#...........#',
      '#..........T#',
      '#############',
    ],
    gateRules: {
      1: { plates: ['A'], switches: [] },
    },
  }),
  defineLevel({
    id: 'two-hands',
    number: 2,
    title: 'Two Hands',
    objective: 'Reach the tree beyond the two-plate gate.',
    hint: 'Plate A opens the way to plate B. Both must be held at once for the last gate.',
    map: [
      '#############',
      '#S.A........#',
      '#...........#',
      '######1######',
      '#...........#',
      '#....B......#',
      '######2######',
      '#........T..#',
      '#############',
    ],
    gateRules: {
      1: { plates: ['A'], switches: [] },
      2: { plates: ['A', 'B'], switches: [] },
    },
  }),
  defineLevel({
    id: 'lantern-grove',
    number: 3,
    title: 'The Lantern in the Grove',
    objective: 'Reach the Christmas tree in the grove.',
    hint: 'The lantern switch stays lit for this attempt. The grove gate needs the lantern lit and plate C held.',
    map: [
      '###############',
      '#...#.........#',
      '#...1.B.......#',
      '#...#.........#',
      '#...#......2###',
      '#...#....#....#',
      '#.A.#....#.C..#',
      '#...#.T..3....#',
      '#.S.#....#..K.#',
      '#...#....#....#',
      '###############',
    ],
    gateRules: {
      1: { plates: ['A'], switches: [] },
      2: { plates: ['B'], switches: [] },
      3: { plates: ['C'], switches: ['K'] },
    },
  }),
  defineLevel({
    id: 'echo-choir',
    number: 4,
    title: 'The Echo Choir',
    objective: 'Play the bells in order: C, then G, then E. Then go through the gate.',
    hint: 'Walk to the C bell and press R to rewind. Your echo will copy your walk. In the next try, wait for your echo to ring C. Then step on G and E.',
    map: [
      '############',
      '#S.g.e.c.1T#',
      '############',
    ],
    melody: ['C', 'G', 'E'],
    gateRules: {
      1: { plates: [], switches: [], melody: true },
    },
  }),
]);

/**
 * Validated, compiled levels ready for the simulation and controller.
 * Importing this module fails fast if an authored map is malformed.
 */
export const LEVELS = Object.freeze(RAW_LEVELS.map((rawLevel) => compileLevel(rawLevel)));
