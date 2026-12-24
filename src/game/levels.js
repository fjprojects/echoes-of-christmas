import { compileLevel } from './simulation.js';

/**
 * Raw authored levels. Maps are the single source of truth for positions;
 * gate wiring lives beside them in gateRules.
 */
function defineLevel(level) {
  const gateRules = {};
  for (const [gateId, rule] of Object.entries(level.gateRules)) {
    gateRules[gateId] = Object.freeze({
      plates: Object.freeze([...(rule.plates ?? [])]),
      switches: Object.freeze([...(rule.switches ?? [])]),
    });
  }

  return Object.freeze({
    ...level,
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
]);

/**
 * Validated, compiled levels ready for the simulation and controller.
 * Importing this module fails fast if an authored map is malformed.
 */
export const LEVELS = Object.freeze(RAW_LEVELS.map((rawLevel) => compileLevel(rawLevel)));
