import { compileLevel } from './simulation.js';
import { CAMPAIGN_MANIFEST, CHAPTERS, LEVEL_BY_ID } from './campaignManifest.js';

export { CAMPAIGN_MANIFEST, CHAPTERS, LEVEL_BY_ID };

/**
 * Raw authored levels from the central 25-level campaign manifest.
 * Maps are the single source of truth for positions; gate wiring lives in gateRules.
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

export const RAW_LEVELS = Object.freeze(CAMPAIGN_MANIFEST.map(defineLevel));

/**
 * Validated, compiled levels ready for the simulation and controller.
 * Importing this module fails fast if an authored map is malformed.
 */
export const LEVELS = Object.freeze(RAW_LEVELS.map((rawLevel) => compileLevel(rawLevel)));
