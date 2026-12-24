/**
 * Canonical timeline actions.
 *
 * Recordings store these string codes directly. Keeping them readable makes
 * echo logs, tests, and debugging straightforward.
 */
export const ACTIONS = Object.freeze({
  UP: 'UP',
  DOWN: 'DOWN',
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
  WAIT: 'WAIT',
});

/**
 * Grid delta for every action, including WAIT.
 * X grows to the right; Y grows downward.
 */
export const ACTION_DELTAS = Object.freeze({
  [ACTIONS.UP]: Object.freeze({ dx: 0, dy: -1 }),
  [ACTIONS.DOWN]: Object.freeze({ dx: 0, dy: 1 }),
  [ACTIONS.LEFT]: Object.freeze({ dx: -1, dy: 0 }),
  [ACTIONS.RIGHT]: Object.freeze({ dx: 1, dy: 0 }),
  [ACTIONS.WAIT]: Object.freeze({ dx: 0, dy: 0 }),
});

export const ACTION_CODES = Object.freeze(Object.values(ACTIONS));

export function isAction(value) {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(ACTION_DELTAS, value)
  );
}
