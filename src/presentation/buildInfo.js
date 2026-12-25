/**
 * Echoes of Christmas — Central Prototype & Build Metadata
 *
 * Single source of truth for prototype number, build identifier, level codes,
 * and run report formatting. Never fabricates a build number.
 */

export const PROTOTYPE_ID = 'PROTO-01';

/**
 * Normalize a raw build identifier (for example a Git SHA or Vercel commit SHA).
 * Returns `'LOCAL'` when no real build metadata is available.
 */
export function normalizeBuildId(raw) {
  if (typeof raw !== 'string') return 'LOCAL';
  const trimmed = raw.trim();
  if (!trimmed) return 'LOCAL';

  const withoutPrefix = trimmed.replace(/^BUILD-/i, '');
  if (!withoutPrefix) return 'LOCAL';

  // Shorten full Git SHAs to 7 lowercase characters for clean display.
  if (/^[0-9a-f]{7,40}$/i.test(withoutPrefix)) {
    return withoutPrefix.slice(0, 7).toLowerCase();
  }

  return withoutPrefix;
}

/**
 * Resolve the actual build ID from available Vite/Vercel/Node metadata.
 * Falls back strictly to `'LOCAL'` when unavailable.
 */
export function resolveBuildId(envOverride) {
  if (envOverride !== undefined) {
    return normalizeBuildId(envOverride);
  }

  try {
    const viteEnv = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
    const fromVite =
      viteEnv?.VITE_BUILD_ID ||
      viteEnv?.VITE_VERCEL_GIT_COMMIT_SHA ||
      viteEnv?.VITE_GIT_COMMIT_SHA;
    if (fromVite) return normalizeBuildId(fromVite);
  } catch {
    // Ignore when import.meta.env is unavailable.
  }

  if (typeof globalThis !== 'undefined' && globalThis.__ECHOES_BUILD_ID__) {
    return normalizeBuildId(String(globalThis.__ECHOES_BUILD_ID__));
  }

  try {
    const procEnv = typeof process !== 'undefined' ? process.env : undefined;
    const fromNode =
      procEnv?.VITE_BUILD_ID ||
      procEnv?.VERCEL_GIT_COMMIT_SHA ||
      procEnv?.VITE_VERCEL_GIT_COMMIT_SHA ||
      procEnv?.GIT_COMMIT_SHA;
    if (fromNode) return normalizeBuildId(fromNode);
  } catch {
    // Ignore when process.env is unavailable in browsers.
  }

  return 'LOCAL';
}

export const BUILD_ID = resolveBuildId();

/**
 * Determine whether the compact prototype label should be shown on screen.
 * Shows during local development, when a real build ID is present, or when
 * explicitly enabled via `VITE_SHOW_PROTO_LABEL=1`. Hides `PROTO-01 · LOCAL`
 * in production builds unless explicitly opted in.
 */
export function shouldShowPrototypeLabel(buildId = BUILD_ID, options = {}) {
  const id = normalizeBuildId(buildId);
  if (typeof options.showOverride === 'boolean') return options.showOverride;

  let isProd = false;
  let explicitShow = false;
  try {
    const viteEnv = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
    if (viteEnv) {
      isProd = Boolean(viteEnv.PROD);
      explicitShow = String(viteEnv.VITE_SHOW_PROTO_LABEL || '') === '1';
    }
  } catch { /* ignore */ }

  if (explicitShow) return true;
  if (id === 'LOCAL' && isProd) return false;
  return true;
}

/**
 * Format the compact display badge, e.g.
 *   - `'PROTO-01 · BUILD-a1b2c3d'` when a real build ID is present
 *   - `'PROTO-01 · LOCAL'` when running locally without build metadata
 */
export function formatPrototypeLabel(buildId = BUILD_ID) {
  const id = normalizeBuildId(buildId);
  return id === 'LOCAL'
    ? `${PROTOTYPE_ID} · LOCAL`
    : `${PROTOTYPE_ID} · BUILD-${id}`;
}

/**
 * Format a 0-based level index as a compact code such as `L01`, `L02`, `L04`.
 */
export function formatLevelCode(levelIndex = 0) {
  const num = Math.max(1, Math.floor(Number(levelIndex) || 0) + 1);
  return `L${String(num).padStart(2, '0')}`;
}

/**
 * Build the plain-text run report copied from Pause or Victory screens.
 * Uses only real values supplied by the current game state.
 */
export function formatRunReport({
  levelIndex = 0,
  turns = 0,
  echoes = 0,
  buildId = BUILD_ID,
} = {}) {
  const id = normalizeBuildId(buildId);
  const safeTurns = Number.isFinite(Number(turns)) ? Math.max(0, Math.floor(Number(turns))) : 0;
  const safeEchoes = Number.isFinite(Number(echoes)) ? Math.max(0, Math.floor(Number(echoes))) : 0;

  return [
    `Prototype: ${PROTOTYPE_ID}`,
    `Build: ${id}`,
    `Level: ${formatLevelCode(levelIndex)}`,
    `Turns: ${safeTurns}`,
    `Echoes: ${safeEchoes}`,
  ].join('\n');
}
