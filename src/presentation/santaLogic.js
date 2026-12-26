/**
 * Pure presentation rules for Santa's melody reactions.
 *
 * These helpers only compare two UI snapshots. They never read or change the
 * game controller, so they are safe to call from updateState and from tests.
 */

function asFiniteInteger(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : fallback;
}

function echoCountOf(snapshot) {
  return Array.isArray(snapshot?.echoes) ? snapshot.echoes.length : 0;
}

function melodyOf(snapshot) {
  return Array.isArray(snapshot?.melody) ? snapshot.melody : [];
}

/**
 * Describe what happened between two presentation snapshots.
 *
 * - A new level clears old dialogue and never counts as a wrong bell.
 * - A rewind resets to turn 0 and adds an echo. It never counts as a wrong bell.
 * - A restart resets to turn 0 and clears echoes. It never counts as a wrong bell.
 * - A wrong bell is a real decrease in melody progress while the turn advanced.
 * - Correct C/G/E progress returns one of the positive progress tags.
 */
export function classifySantaTransition(previous, next) {
  const prevLevel = asFiniteInteger(previous?.levelIndex, 0);
  const nextLevel = asFiniteInteger(next?.levelIndex, 0);
  const prevTurn = asFiniteInteger(previous?.turn, 0);
  const nextTurn = asFiniteInteger(next?.turn, 0);
  const prevProgress = asFiniteInteger(previous?.melodyProgress, 0);
  const nextProgress = asFiniteInteger(next?.melodyProgress, 0);
  const prevEchoes = echoCountOf(previous);
  const nextEchoes = echoCountOf(next);
  const prevMelody = melodyOf(previous);
  const nextMelody = melodyOf(next);

  const levelChanged = prevLevel !== nextLevel;
  // A restart after a rewind already has turn 0, so also detect cleared echoes.
  const resetToStart =
    !levelChanged &&
    nextTurn === 0 &&
    (prevTurn > 0 || nextEchoes < prevEchoes);
  const rewound =
    !levelChanged &&
    nextTurn === 0 &&
    prevTurn > 0 &&
    nextEchoes > prevEchoes;
  const restarted = resetToStart && !rewound;
  const hasMelody = nextMelody.length > 0;
  const melodyWasActive = prevMelody.length > 0 && hasMelody;
  const turnAdvanced = nextTurn > prevTurn;

  const wrongBell =
    !levelChanged &&
    !rewound &&
    !restarted &&
    melodyWasActive &&
    turnAdvanced &&
    nextProgress < prevProgress &&
    prevProgress > 0;

  let encouragement = null;
  if (wrongBell) {
    encouragement = 'progressMelodyReset';
  } else if (!levelChanged && !rewound && !restarted && melodyWasActive && turnAdvanced) {
    if (nextProgress > prevProgress && nextProgress < nextMelody.length) {
      encouragement = nextProgress === 1 ? 'progressMelody1' : 'progressMelody2';
    } else if (nextProgress >= nextMelody.length && prevProgress < nextMelody.length) {
      encouragement = 'progressGate';
    }
  }

  return {
    levelChanged,
    restarted,
    rewound,
    wrongBell,
    encouragement,
    // A visible Santa line from the old attempt must not survive these resets.
    clearDialogue: levelChanged || restarted || rewound,
    resetMilestones: levelChanged || restarted || rewound,
  };
}
