import { isAction } from './actions.js';
import { LEVELS } from './levels.js';
import {
  createAttempt,
  deriveWorld,
  getEchoAction,
  step,
} from './simulation.js';

export const PHASES = Object.freeze({
  TITLE: 'title',
  PLAYING: 'playing',
  PAUSED: 'paused',
  SOLVED: 'solved',
  FAILED: 'failed',
  COMPLETE: 'complete',
});

/**
 * Owns timeline history and level flow. The simulation itself stays pure;
 * this class supplies the echo logs and player commands for each tick.
 */
export class GameController {
  #levels;
  #phase = PHASES.TITLE;
  #levelIndex = 0;
  #echoLogs = [];
  #recording = [];
  #sim;

  constructor(levels = LEVELS) {
    if (!Array.isArray(levels) || levels.length === 0) {
      throw new TypeError('GameController requires at least one compiled level.');
    }
    this.#levels = Object.freeze([...levels]);
    this.#sim = createAttempt(this.#levels[0], 0);
  }

  get totalLevels() {
    return this.#levels.length;
  }

  get phase() {
    return this.#phase;
  }

  get levelIndex() {
    return this.#levelIndex;
  }

  get level() {
    return this.#levels[this.#levelIndex];
  }

  get sim() {
    return this.#sim;
  }

  get lives() {
    return this.#sim.lives ?? 5;
  }

  get maxLives() {
    return this.#sim.maxLives ?? 5;
  }

  /** Derived plates, latches, and gates for the current simulation state. */
  get world() {
    return deriveWorld(this.level, this.#sim);
  }

  get tick() {
    return this.#sim.tick;
  }

  /** Immutable echo logs, oldest first. Returns a copy of the outer list. */
  get echoLogs() {
    return this.#echoLogs.slice();
  }

  get echoCount() {
    return this.#echoLogs.length;
  }

  /** The current attempt's accepted commands. Returns a defensive copy. */
  get recording() {
    return this.#recording.slice();
  }

  /** Starts a fresh campaign at level one, clearing all timeline history. */
  startGame() {
    this.#levelIndex = 0;
    this.#echoLogs = [];
    this.#recording = [];
    this.#sim = createAttempt(this.level, 0);
    this.#phase = PHASES.PLAYING;
    return {
      accepted: true,
      events: [{ type: 'levelStarted', levelIndex: 0, levelId: this.level.id }],
    };
  }

  /** Pauses an active attempt without changing its simulation state. */
  pause() {
    if (this.#phase !== PHASES.PLAYING) {
      return { accepted: false, reason: 'not-playing', events: [] };
    }
    this.#phase = PHASES.PAUSED;
    return { accepted: true, events: [{ type: 'paused' }] };
  }

  /** Resumes a paused attempt from the exact tick where it stopped. */
  resume() {
    if (this.#phase !== PHASES.PAUSED) {
      return { accepted: false, reason: 'not-paused', events: [] };
    }
    this.#phase = PHASES.PLAYING;
    return { accepted: true, events: [{ type: 'resumed' }] };
  }

  /** Convenience bridge for UI callbacks that pass the desired pause state. */
  setPaused(paused) {
    return paused ? this.pause() : this.resume();
  }

  /**
   * Clears all echoes and timeline progress for the current level and starts
   * a fresh attempt. Useful from pause, gameplay, or the level-complete screen.
   */
  restartRoom() {
    if (
      this.#phase !== PHASES.PLAYING &&
      this.#phase !== PHASES.PAUSED &&
      this.#phase !== PHASES.SOLVED &&
      this.#phase !== PHASES.FAILED
    ) {
      return { accepted: false, reason: 'not-in-level', events: [] };
    }

    this.#echoLogs = [];
    this.#recording = [];
    this.#sim = createAttempt(this.level, 0);
    this.#phase = PHASES.PLAYING;

    return {
      accepted: true,
      events: [
        {
          type: 'roomRestarted',
          levelIndex: this.#levelIndex,
          levelId: this.level.id,
        },
      ],
    };
  }

  /** Starts any level directly from a fresh timeline. */
  selectLevel(levelIndex) {
    if (!Number.isInteger(levelIndex)) {
      throw new TypeError('Level index must be an integer.');
    }
    if (levelIndex < 0 || levelIndex >= this.#levels.length) {
      throw new RangeError(`Level index out of range: ${levelIndex}.`);
    }

    this.#levelIndex = levelIndex;
    this.#echoLogs = [];
    this.#recording = [];
    this.#sim = createAttempt(this.level, 0);
    this.#phase = PHASES.PLAYING;

    return {
      accepted: true,
      events: [
        {
          type: 'levelStarted',
          levelIndex,
          levelId: this.level.id,
        },
      ],
    };
  }

  /** Returns to the title screen and clears the active campaign state. */
  returnToTitle() {
    this.#levelIndex = 0;
    this.#echoLogs = [];
    this.#recording = [];
    this.#sim = createAttempt(this.level, 0);
    this.#phase = PHASES.TITLE;
    return { accepted: true, events: [{ type: 'returnedToTitle' }] };
  }

  /**
   * Submits one player action and advances exactly one tick, including when
   * the move is blocked. The action is recorded verbatim. Echoes replay their
   * logs at the same tick index and wait forever after their log ends.
   */
  handleAction(action) {
    if (this.#phase !== PHASES.PLAYING) {
      return { accepted: false, reason: 'not-playing', events: [] };
    }
    if (!isAction(action)) {
      throw new TypeError(`Unknown action: ${String(action)}`);
    }

    const tick = this.#sim.tick;
    const intents = [
      action,
      ...this.#echoLogs.map((log) => getEchoAction(log, tick)),
    ];

    const result = step(this.level, this.#sim, intents);
    this.#sim = result.sim;
    this.#recording.push(action);

    if (result.solved) {
      this.#phase = PHASES.SOLVED;
    } else if ((result.sim.lives ?? 5) <= 0) {
      this.#phase = PHASES.FAILED;
    }

    return {
      accepted: true,
      events: result.events,
      solved: result.solved,
      tick: this.#sim.tick,
    };
  }

  /**
   * Saves the current recording as a persistent echo and begins a new attempt.
   * An empty recording is ignored. Switch latches never carry across a reset.
   */
  resetTimeline() {
    if (this.#phase !== PHASES.PLAYING) {
      return { accepted: false, reason: 'not-playing', events: [] };
    }
    if (this.#recording.length === 0) {
      return { accepted: false, reason: 'empty-recording', events: [] };
    }

    this.#echoLogs.push(Object.freeze(this.#recording.slice()));
    this.#recording = [];
    this.#sim = createAttempt(this.level, this.#echoLogs.length, this.#sim.lives);

    return {
      accepted: true,
      events: [{ type: 'reset', echoCount: this.#echoLogs.length }],
      echoCount: this.#echoLogs.length,
      tick: 0,
    };
  }

  /**
   * Leaves a solved level. After the final level the phase becomes complete;
   * call startGame() to play the campaign again.
   */
  nextLevel() {
    if (this.#phase !== PHASES.SOLVED) {
      return { accepted: false, reason: 'not-solved', events: [] };
    }

    const nextIndex = this.#levelIndex + 1;
    if (nextIndex >= this.#levels.length) {
      this.#phase = PHASES.COMPLETE;
      return {
        accepted: true,
        complete: true,
        events: [{ type: 'campaignComplete' }],
      };
    }

    this.#levelIndex = nextIndex;
    this.#echoLogs = [];
    this.#recording = [];
    this.#sim = createAttempt(this.level, 0);
    this.#phase = PHASES.PLAYING;

    return {
      accepted: true,
      complete: false,
      events: [
        {
          type: 'levelStarted',
          levelIndex: nextIndex,
          levelId: this.level.id,
        },
      ],
    };
  }
}
