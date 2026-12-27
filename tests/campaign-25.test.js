import test from 'node:test';
import assert from 'node:assert/strict';

import { CAMPAIGN_MANIFEST, CHAPTERS, LEVELS, RAW_LEVELS } from '../src/game/levels.js';
import { GameController, PHASES } from '../src/game/gameController.js';
import { compileLevel, createAttempt, getHazardState, step } from '../src/game/simulation.js';
import { ACTIONS } from '../src/game/actions.js';
import {
  PYRAMID_ROW_COUNTS,
  buildPyramidRows,
  calculateStars,
  computeUnlockedLevelIds,
  getCampaignSummary,
  isCampaignComplete,
  migrateSavedProgress,
  resolveContinueLevelIndex,
} from '../src/presentation/ui.js';

function isSoloSolvable(level) {
  const start = createAttempt(level, 0);
  const queue = [start];
  const seen = new Set([
    `${start.positions[0].x},${start.positions[0].y}|${start.melodyProgress}|${start.latches.K ? 1 : 0}`,
  ]);
  const allActions = Object.values(ACTIONS);
  let steps = 0;

  while (queue.length > 0 && steps < 25000) {
    steps += 1;
    const sim = queue.shift();
    for (const action of allActions) {
      const res = step(level, sim, [action]);
      if (res.solved) return true;
      const p = res.sim.positions[0];
      const key = `${p.x},${p.y}|${res.sim.melodyProgress}|${res.sim.latches.K ? 1 : 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(res.sim);
    }
  }
  return false;
}

test('campaign has 5 chapters and 25 unique levels with complete metadata', () => {
  assert.equal(CHAPTERS.length, 5);
  assert.equal(CAMPAIGN_MANIFEST.length, 25);
  assert.equal(RAW_LEVELS.length, 25);
  assert.equal(LEVELS.length, 25);

  const ids = new Set();
  const titles = new Set();
  const mapSigs = new Set();

  for (const ch of CHAPTERS) {
    assert.equal(ch.levelIds.length, 5, `${ch.id} should have exactly 5 levels`);
  }

  for (const entry of CAMPAIGN_MANIFEST) {
    assert.equal(ids.has(entry.id), false, `Duplicate id: ${entry.id}`);
    assert.equal(titles.has(entry.title), false, `Duplicate title: ${entry.title}`);
    const sig = entry.map.join('\n');
    assert.equal(mapSigs.has(sig), false, `Duplicate map: ${entry.id}`);
    ids.add(entry.id);
    titles.add(entry.title);
    mapSigs.add(sig);

    assert.ok(entry.objective.length > 8, `Missing objective for ${entry.id}`);
    assert.ok(entry.challenge.length > 8, `Missing challenge for ${entry.id}`);
    assert.ok(entry.hint.length > 8, `Missing hint for ${entry.id}`);
    assert.ok(entry.santaIntro.length > 8, `Missing santaIntro for ${entry.id}`);
    assert.ok(entry.parTurns > 0, `Invalid parTurns for ${entry.id}`);
    assert.ok(entry.minEchoes >= 1, `Invalid minEchoes for ${entry.id}`);
    assert.equal(entry.referenceSolution.length, entry.minEchoes + 1);
  }

  // Original 4 stable IDs preserved as chapter openers
  assert.equal(LEVELS[0].id, 'first-echo');
  assert.equal(LEVELS[5].id, 'two-hands');
  assert.equal(LEVELS[10].id, 'lantern-grove');
  assert.equal(LEVELS[15].id, 'echo-choir');
});

for (let idx = 0; idx < CAMPAIGN_MANIFEST.length; idx += 1) {
  const entry = CAMPAIGN_MANIFEST[idx];
  test(`Level ${entry.number} (${entry.id}) solves via reference solution and requires echoes`, () => {
    const compiled = LEVELS[idx];
    assert.equal(compiled.id, entry.id);

    const controller = new GameController([compiled]);
    controller.startGame();

    for (let attemptIdx = 0; attemptIdx < entry.referenceSolution.length; attemptIdx += 1) {
      const moves = entry.referenceSolution[attemptIdx];
      for (const move of moves) {
        const res = controller.handleAction(move);
        assert.equal(res.accepted, true, `${entry.id} rejected ${move}`);
      }
      if (attemptIdx < entry.referenceSolution.length - 1) {
        assert.notEqual(controller.phase, PHASES.SOLVED, `${entry.id} solved early on attempt ${attemptIdx}`);
        assert.equal(controller.resetTimeline().accepted, true, `${entry.id} rewind failed`);
      }
    }

    assert.equal(controller.phase, PHASES.SOLVED, `${entry.id} did not reach solved state`);
    assert.equal(controller.echoCount, entry.minEchoes, `${entry.id} echoCount mismatch`);
    assert.equal(controller.tick, entry.parTurns, `${entry.id} parTurns mismatch`);
    assert.equal(isSoloSolvable(compiled), false, `${entry.id} should not be solo-solvable`);
  });
}

test('legacy 4-level saves migrate safely to the 25-level campaign', () => {
  const legacySave = {
    levelIndex: 3,
    completedLevels: ['first-echo', 1, 'lantern-grove'],
    turn: 9,
    echoCount: 1,
    levelName: 'The Echo Choir',
    hasProgress: true,
  };
  const migrated = migrateSavedProgress(legacySave, CAMPAIGN_MANIFEST);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.levelId, 'echo-choir');
  assert.equal(migrated.levelIndex, 15);
  assert.deepEqual(migrated.completedLevels.sort(), ['first-echo', 'lantern-grove', 'two-hands']);
  assert.ok(migrated.unlockedLevelIds.includes('first-echo'));
  assert.ok(migrated.unlockedLevelIds.includes('two-hands'));
  assert.ok(migrated.unlockedLevelIds.includes('lantern-grove'));
  assert.ok(migrated.unlockedLevelIds.includes('echo-choir'));
  assert.ok(migrated.unlockedLevelIds.includes('frosty-detour'), 'completing first-echo unlocks level 2');
});

test('progressive unlocking unlocks next level only after completing prerequisite', () => {
  const fresh = computeUnlockedLevelIds(CAMPAIGN_MANIFEST, []);
  assert.deepEqual(fresh, ['first-echo']);

  const afterOne = computeUnlockedLevelIds(CAMPAIGN_MANIFEST, ['first-echo']);
  assert.ok(afterOne.includes('first-echo'));
  assert.ok(afterOne.includes('frosty-detour'));
  assert.equal(afterOne.includes('two-hands'), false);

  const afterCh1 = computeUnlockedLevelIds(
    CAMPAIGN_MANIFEST,
    CHAPTERS[0].levelIds,
  );
  assert.ok(afterCh1.includes('two-hands'), 'finishing chapter 1 unlocks chapter 2 opener');
  assert.equal(afterCh1.includes('lantern-grove'), false);
});

test('pyramid layout builds 5 centered rows of 1, 3, 5, 7, 9 tiles in sequential order', () => {
  const rows = buildPyramidRows(CAMPAIGN_MANIFEST);
  assert.equal(rows.length, 5);
  assert.deepEqual(rows.map((r) => r.length), [...PYRAMID_ROW_COUNTS]);
  const flattened = rows.flat();
  assert.equal(flattened.length, 25);
  flattened.forEach((item, idx) => {
    assert.equal(item.idx, idx);
    assert.equal(item.lvl.number, idx + 1);
  });
});

test('three-star calculation, summary totals, and non-downgrading persistence work accurately', () => {
  assert.equal(calculateStars(0, 20), 0);
  assert.equal(calculateStars(-1, 20), 0);

  assert.equal(calculateStars(18, 20), 3);
  assert.equal(calculateStars(20, 20), 3);
  assert.equal(calculateStars(21, 20), 2);
  assert.equal(calculateStars(30, 20), 2);
  assert.equal(calculateStars(31, 20), 1);

  assert.equal(calculateStars(15, 15), 3);
  assert.equal(calculateStars(23, 15), 2);
  assert.equal(calculateStars(24, 15), 1);

  const migrated = migrateSavedProgress(
    {
      version: 2,
      levelId: 'frosty-detour',
      levelIndex: 1,
      completedLevels: ['first-echo', 'frosty-detour'],
      bestTurns: {
        'first-echo': 16,
        'frosty-detour': 25,
      },
      bestStars: {
        'frosty-detour': 2,
      },
    },
    CAMPAIGN_MANIFEST,
  );
  assert.equal(migrated.bestStars['first-echo'], 3);
  assert.equal(migrated.bestStars['frosty-detour'], 2);

  const summary = getCampaignSummary(
    CAMPAIGN_MANIFEST,
    {
      completedLevels: ['first-echo', 'frosty-detour'],
      bestTurns: { 'first-echo': 16, 'frosty-detour': 25, 'patient-step': 10 },
      bestStars: { 'first-echo': 3, 'frosty-detour': 2, 'patient-step': 3 },
    },
    CHAPTERS,
  );
  assert.equal(summary.completedCount, 2);
  assert.equal(summary.totalLevels, 25);
  assert.equal(summary.totalStars, 5);
  assert.equal(summary.maxStars, 75);
});

test('five lives, rolling ice-ball warnings, collision knockback, retry, and pause/resume work deterministically', () => {
  // Levels 1-5 have 0 hazards
  for (let i = 0; i < 5; i += 1) {
    assert.equal(LEVELS[i].hazards.length, 0, `Level ${i + 1} should have no hazards`);
  }

  // Deterministic hazard fixture: ice ball patrols (2,1) <-> (3,1) with stepInterval 1
  const hazardLevel = compileLevel({
    id: 'hazard-test',
    number: 99,
    title: 'Hazard Test',
    map: [
      '#######',
      '#S...T#',
      '#######',
    ],
    gateRules: {},
    hazards: [{ id: 'ice-1', path: [{ x: 2, y: 1 }, { x: 3, y: 1 }], stepInterval: 1, phase: 0 }],
  });

  const ctrl = new GameController([hazardLevel]);
  ctrl.startGame();
  assert.equal(ctrl.lives, 5);
  assert.equal(ctrl.maxLives, 5);

  // Warning appears 1 turn before movement
  const h0 = getHazardState(hazardLevel.hazards, 0)[0];
  assert.deepEqual({ x: h0.x, y: h0.y }, { x: 2, y: 1 });
  assert.equal(h0.willMoveNextTurn, true);
  assert.deepEqual({ x: h0.nextX, y: h0.nextY }, { x: 3, y: 1 });

  // Move right onto (2,1) on tick 1 -> ice ball moves to (3,1), no collision
  const r1 = ctrl.handleAction(ACTIONS.RIGHT);
  assert.equal(r1.accepted, true);
  assert.equal(ctrl.lives, 5);
  assert.deepEqual(ctrl.sim.positions[0], { x: 2, y: 1 });

  // Pause & resume preserve remaining lives
  ctrl.pause();
  assert.equal(ctrl.lives, 5);
  ctrl.resume();
  assert.equal(ctrl.lives, 5);

  // Wait on (2,1) while ice ball moves back to (2,1) -> collision!
  const r2 = ctrl.handleAction(ACTIONS.WAIT);
  assert.equal(r2.accepted, true);
  assert.equal(ctrl.lives, 4);

  // Trigger 4 more collisions -> 0 lives -> PHASES.FAILED
  for (let hit = 0; hit < 4; hit += 1) {
    // Wait until hazard hits (2,1) every 2 turns
    while (ctrl.lives > 4 - (hit + 1) && ctrl.phase === PHASES.PLAYING) {
      ctrl.handleAction(ACTIONS.WAIT);
    }
  }
  assert.equal(ctrl.lives, 0);
  assert.equal(ctrl.phase, PHASES.FAILED);

  // Retry resets lives to 5 and returns to PHASES.PLAYING
  const retry = ctrl.restartRoom();
  assert.equal(retry.accepted, true);
  assert.equal(ctrl.phase, PHASES.PLAYING);
  assert.equal(ctrl.lives, 5);
});

test('resolveContinueLevelIndex targets the next incomplete level after completing Level 1', () => {
  const target = resolveContinueLevelIndex(LEVELS, {
    levelIndex: 0,
    completedLevels: ['first-echo'],
    unlockedLevelIds: ['first-echo', 'frosty-detour'],
  });
  assert.equal(target, 1, 'Level 1 done: Continue should target Level 2 (frosty-detour)');
});

test('resolveContinueLevelIndex targets the next incomplete level after completing Level 2', () => {
  const target = resolveContinueLevelIndex(LEVELS, {
    levelIndex: 1,
    completedLevels: ['first-echo', 'frosty-detour'],
    unlockedLevelIds: ['first-echo', 'frosty-detour', 'patient-step'],
  });
  assert.equal(target, 2, 'Level 2 done: Continue should target Level 3 (patient-step)');
});

test('resolveContinueLevelIndex targets the next unlocked incomplete level after completing Level 5', () => {
  const target = resolveContinueLevelIndex(LEVELS, {
    levelIndex: 4,
    completedLevels: CHAPTERS[0].levelIds,
    unlockedLevelIds: computeUnlockedLevelIds(LEVELS, CHAPTERS[0].levelIds, []),
  });
  assert.equal(target, 5, 'Level 5 done: Continue should target Level 6 (two-hands)');
});

test('resolveContinueLevelIndex restores an unlocked selected level that is still incomplete', () => {
  const target = resolveContinueLevelIndex(LEVELS, {
    levelIndex: 5,
    completedLevels: [],
    unlockedLevelIds: ['first-echo'],
  });
  assert.equal(target, 5, 'incomplete selected level: Continue restores the selected level');
});

test('resolveContinueLevelIndex falls back to level one when there is no saved progress', () => {
  assert.equal(resolveContinueLevelIndex(LEVELS, null), 0);
  assert.equal(resolveContinueLevelIndex(LEVELS, undefined), 0);
});

function allCompletedProgress(levelIndex = LEVELS.length - 1) {
  return {
    version: 2,
    levelId: LEVELS[levelIndex].id,
    levelIndex,
    completedLevels: LEVELS.map((l) => l.id),
    unlockedLevelIds: LEVELS.map((l) => l.id),
    bestTurns: Object.fromEntries(LEVELS.map((l) => [l.id, 20])),
    turn: 1,
  };
}

test('fresh player is not campaign complete and Continue falls back to level one', () => {
  assert.equal(isCampaignComplete(LEVELS, null), false);
  assert.equal(isCampaignComplete(LEVELS, undefined), false);
  assert.equal(isCampaignComplete(LEVELS, { levelIndex: 0, completedLevels: [] }), false);
});

test('completing Level 1 is not campaign complete and Continue targets Level 2', () => {
  const save = {
    levelIndex: 0,
    completedLevels: ['first-echo'],
    unlockedLevelIds: ['first-echo', 'frosty-detour'],
  };
  assert.equal(isCampaignComplete(LEVELS, save), false);
  assert.equal(resolveContinueLevelIndex(LEVELS, save), 1);
});

test('completing Level 1-5 is not campaign complete and Continue targets Level 6', () => {
  const save = {
    levelIndex: 4,
    completedLevels: CHAPTERS[0].levelIds,
    unlockedLevelIds: computeUnlockedLevelIds(LEVELS, CHAPTERS[0].levelIds, []),
  };
  assert.equal(isCampaignComplete(LEVELS, save), false);
  assert.equal(resolveContinueLevelIndex(LEVELS, save), 5);
});

test('all 25 levels completed marks campaign complete and continues nowhere', () => {
  const save = allCompletedProgress(LEVELS.length - 1);
  assert.equal(isCampaignComplete(LEVELS, save), true);
  assert.equal(resolveContinueLevelIndex(LEVELS, save), -1, 'no misleading Continue target when campaign complete');
});

test('all 25 levels completed persists after a browser refresh (serialized save)', () => {
  const save = allCompletedProgress(LEVELS.length - 1);
  const roundTripped = migrateSavedProgress(save, LEVELS);
  assert.equal(roundTripped.completedLevels.length, LEVELS.length);
  assert.equal(isCampaignComplete(LEVELS, roundTripped), true);
  assert.equal(resolveContinueLevelIndex(LEVELS, roundTripped), -1);
});

test('campaign completion preserves completed records and best turns before New Game', () => {
  const save = allCompletedProgress(LEVELS.length - 1);
  assert.equal(isCampaignComplete(LEVELS, save), true);
  assert.equal(save.completedLevels.length, LEVELS.length, 'completed records preserved');
  assert.equal(Object.keys(save.bestTurns).length, LEVELS.length, 'best turns preserved');
  assert.equal(resolveContinueLevelIndex(LEVELS, save), -1, 'Continue is not shown/misleading once complete');
});

test('replaying completed levels stays possible after campaign completion', () => {
  const save = allCompletedProgress(LEVELS.length - 1);
  const unlocked = computeUnlockedLevelIds(LEVELS, save.completedLevels, save.unlockedLevelIds);
  assert.equal(unlocked.length, LEVELS.length, 'every completed level remains unlocked for replay');
  for (const lvl of LEVELS) {
    assert.ok(unlocked.includes(lvl.id), `${lvl.id} should remain replayable`);
  }
});
