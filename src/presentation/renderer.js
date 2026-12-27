/**
 * Echoes of Christmas — Main Canvas Renderer
 *
 * Manages responsive DPR canvas sizing, offscreen static backdrop caching,
 * flexible game-state normalization, smooth visual actor interpolation
 * (decoupled from discrete simulation), ambient title/victory vistas, and
 * clean lifecycle teardown.
 */

import {
  drawAurora,
  drawBrassGate,
  drawFloorTile,
  drawFrostEcho,
  drawGarland,
  drawGreatEverlight,
  drawLanternSwitch,
  drawLinkThread,
  drawMusicalBell,
  drawNell,
  drawPressurePlate,
  drawRoundedRect,
  drawSanta,
  drawStarSocket,
  drawStaticBackdrop,
  drawTreeTile,
  drawTwinklingStars,
  drawWallTile,
  drawWindowGlowOverlay,
  getBellStyle,
  getEchoTint,
  getLinkStyle,
  seededRandom,
} from './art.js';
import { createEffects } from './effects.js';
import { getSantaPose } from './santa.js';

import { LEVEL_BY_ID } from '../game/campaignManifest.js';
import { getHazardState } from '../game/simulation.js';

const PHASE_TO_SCREEN = Object.freeze({
  title: 'title',
  playing: 'playing',
  paused: 'paused',
  solved: 'levelComplete',
  complete: 'victory',
  levelComplete: 'levelComplete',
  victory: 'victory',
  failed: 'failed',
});

/**
 * Determine the intended minimum echo count strictly from central level metadata
 * rather than guessing from the level index.
 */
export function getLevelMinEchoes(level, levelIndex = 0) {
  if (Number.isInteger(level?.minEchoes) && level.minEchoes >= 1) {
    return level.minEchoes;
  }
  const meta = level?.id ? LEVEL_BY_ID[level.id] : null;
  if (meta && Number.isInteger(meta.minEchoes) && meta.minEchoes >= 1) {
    return meta.minEchoes;
  }
  if (Array.isArray(level?.melody) && level.melody.length > 0) {
    return 1;
  }
  return Math.max(1, (levelIndex ?? 0) + 1);
}

/**
 * Direct adapter for OpenCode's `GameController` instance (`src/game/gameController.js`).
 * Returns a pure snapshot suitable for both `renderer.setState(...)` and `ui.updateState(...)`
 * without mutating the controller or simulation.
 */
export function controllerToPresentationState(controller) {
  if (!controller || !controller.level || !controller.sim) return DEFAULT_TITLE_STATE;
  const { level, sim, world, tick, levelIndex } = controller;
  const phase = controller.phase || 'title';
  const screen = PHASE_TO_SCREEN[phase] || 'playing';
  const positions = Array.isArray(sim.positions) ? sim.positions : [];
  const echoLogs = Array.isArray(controller.echoLogs) ? controller.echoLogs : [];

  const plates = (level.plates || []).map((p) => ({
    id: p.id,
    x: p.x,
    y: p.y,
    linkId: p.id,
    active: Boolean(world?.plates?.[p.id]),
  }));

  const switches = (level.switches || []).map((sw) => ({
    id: sw.id,
    x: sw.x,
    y: sw.y,
    linkId: sw.id,
    latched: Boolean(world?.latches?.[sw.id]),
  }));

  const bells = (level.bells || []).map((b) => ({
    id: b.id,
    note: String(b.note || b.id).toUpperCase(),
    x: b.x,
    y: b.y,
  }));

  const melody = Array.isArray(level.melody)
    ? level.melody.map((note) => String(note).toUpperCase())
    : [];
  const melodyProgress = Number.isInteger(sim.melodyProgress) ? sim.melodyProgress : 0;

  const gates = (level.gates || []).map((g) => ({
    id: g.id,
    x: g.x,
    y: g.y,
    linkId: g.id,
    requiresPlates: g.requiresPlates || [],
    requiresSwitches: g.requiresSwitches || [],
    ...(g.requiresMelody === true ? { requiresMelody: true } : {}),
    open: Boolean(world?.gates?.[g.id]),
    closingSoon: false,
  }));

  const playerPos = positions[0] || level.spawn || { x: 0, y: 0 };
  const echoes = positions.slice(1).map((pos, idx) => {
    const log = echoLogs[idx];
    return {
      id: `echo-${idx}`,
      index: idx,
      x: pos.x,
      y: pos.y,
      dir: 'down',
      finished: Boolean(log) && log.length <= (tick ?? 0),
      active: true,
    };
  });

  // Replace 'T' (goal) in ASCII map so it renders as the Star Socket, not a wall tree
  const grid = Array.isArray(level.walkable)
    ? level.walkable.map((row) => row.map((walkable) => (walkable ? '.' : '#')))
    : (level.map || []).map((row) => row.replaceAll('T', '.'));

  const treeTier = screen === 'victory' || screen === 'title'
    ? 3
    : screen === 'levelComplete'
      ? Math.min(3, Math.ceil((((levelIndex ?? 0) + 1) / 25) * 3))
      : Math.min(2, Math.floor((levelIndex ?? 0) / 8));

  const recording = Array.isArray(controller.recording) ? controller.recording : [];
  const canRewind = screen === 'playing' && recording.length > 0;
  const manifestMeta = level?.id ? LEVEL_BY_ID[level.id] : null;

  const hazards = getHazardState(level.hazards || [], tick ?? sim.tick ?? 0);

  return {
    screen,
    lives: Number.isInteger(sim.lives) ? sim.lives : 5,
    maxLives: Number.isInteger(sim.maxLives) ? sim.maxLives : 5,
    hazards,
    levelIndex: levelIndex ?? 0,
    levelId: level.id,
    levelName: level.title,
    levelSubtitle: `Level ${level.number ?? (levelIndex ?? 0) + 1}`,
    chapterId: manifestMeta?.chapterId || '',
    chapterNumber: manifestMeta?.chapterNumber || 1,
    chapterTitle: manifestMeta?.chapterTitle || '',
    difficulty: manifestMeta?.difficulty || '',
    parTurns: manifestMeta?.parTurns ?? null,
    santaIntro: manifestMeta?.santaIntro || '',
    objective: level.objective || '',
    hint: level.hint || '',
    treeTier,
    turn: tick ?? 0,
    canRewind,
    minEchoes: getLevelMinEchoes(level, levelIndex),
    gridWidth: level.cols,
    gridHeight: level.rows,
    grid,
    start: level.spawn,
    exit: level.goal ? { x: level.goal.x, y: level.goal.y, unlocked: true } : null,
    player: { x: playerPos.x, y: playerPos.y, dir: 'down' },
    echoes,
    plates,
    switches,
    bells,
    melody,
    melodyProgress,
    gates,
  };
}

/** Default showcase state rendered on the opening Christmas dashboard. */
const DEFAULT_TITLE_STATE = {
  screen: 'title',
  treeTier: 3,
  grid: [],
  echoes: [],
  plates: [],
  switches: [],
  bells: [],
  melody: [],
  melodyProgress: 0,
  gates: [],
};

/**
 * Normalize an incoming engine state snapshot into a predictable view model
 * without mutating the original object.
 */
function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') return DEFAULT_TITLE_STATE;

  const screen = raw.screen || 'playing';
  const rawGrid = Array.isArray(raw.grid) ? raw.grid : [];
  const rows = rawGrid.length;
  const cols = rows > 0
    ? (typeof rawGrid[0] === 'string' ? rawGrid[0].length : (Array.isArray(rawGrid[0]) ? rawGrid[0].length : 0))
    : (raw.gridWidth || 0);

  const gridWidth = raw.gridWidth || cols;
  const gridHeight = raw.gridHeight || rows;

  const cells = [];
  const derivedPlates = [];
  const derivedGates = [];
  let derivedStart = raw.start || null;
  let derivedExit = raw.exit || null;

  for (let y = 0; y < rows; y++) {
    const row = rawGrid[y];
    const rowArr = [];
    for (let x = 0; x < gridWidth; x++) {
      const cell = typeof row === 'string' ? (row[x] || '.') : (row?.[x] ?? '.');
      if (cell && typeof cell === 'object') {
        const type = cell.type || cell.kind || 'floor';
        rowArr.push(type);
        if (type === 'start' && !derivedStart) derivedStart = { x, y };
        if (type === 'exit' && !derivedExit) derivedExit = { x, y, unlocked: true };
        if (type === 'plate') derivedPlates.push({ id: cell.id || `p-${x}-${y}`, x, y, linkId: cell.linkId ?? cell.id ?? 'a', active: !!cell.active, color: cell.color, glyph: cell.glyph });
        if (type === 'gate') derivedGates.push({ id: cell.id || `g-${x}-${y}`, x, y, linkId: cell.linkId ?? cell.id ?? 'a', open: !!cell.open, closingSoon: !!cell.closingSoon, color: cell.color, glyph: cell.glyph });
      } else {
        const ch = String(cell);
        rowArr.push(ch);
        if ((ch === 'S' || ch === 's') && !derivedStart) derivedStart = { x, y };
        if ((ch === 'E' || ch === 'e') && !derivedExit) derivedExit = { x, y, unlocked: true };
        if (ch === 'P' || ch === 'p') derivedPlates.push({ id: `p-${x}-${y}`, x, y, linkId: 'a', active: false });
        if (ch === 'G' || ch === 'g') derivedGates.push({ id: `g-${x}-${y}`, x, y, linkId: 'a', open: false, closingSoon: false });
      }
    }
    cells.push(rowArr);
  }

  const plates = Array.isArray(raw.plates) ? raw.plates : derivedPlates;
  const switches = Array.isArray(raw.switches) ? raw.switches : [];
  const bells = Array.isArray(raw.bells) ? raw.bells : [];
  const melody = Array.isArray(raw.melody) ? raw.melody.map((n) => String(n).toUpperCase()) : [];
  const melodyProgress = Number.isInteger(raw.melodyProgress) ? Math.max(0, raw.melodyProgress) : 0;
  const gates = Array.isArray(raw.gates) ? raw.gates : derivedGates;
  const echoes = Array.isArray(raw.echoes) ? raw.echoes : [];

  // Map unique linkIds to consistent glyph/color styles
  const linkOrder = new Map();
  const registerLink = (id) => {
    const key = String(id ?? 'default');
    if (!linkOrder.has(key)) linkOrder.set(key, linkOrder.size);
    return linkOrder.get(key);
  };
  for (const p of plates) registerLink(p.linkId ?? p.id);
  for (const sw of switches) registerLink(sw.linkId ?? sw.id);
  for (const g of gates) {
    if (Array.isArray(g.requiresPlates) && g.requiresPlates.length > 0) {
      g.requiresPlates.forEach(registerLink);
    } else if (Array.isArray(g.requiresSwitches) && g.requiresSwitches.length > 0) {
      g.requiresSwitches.forEach(registerLink);
    } else {
      registerLink(g.linkId ?? g.id);
    }
  }

  const styledPlates = plates.map((p, i) => {
    const idx = linkOrder.get(String(p.linkId ?? p.id)) ?? i;
    return {
      id: p.id ?? `plate-${i}`,
      x: p.x ?? 0,
      y: p.y ?? 0,
      linkId: String(p.linkId ?? p.id ?? 'a'),
      active: !!(p.active ?? p.pressed),
      style: getLinkStyle(idx, p),
    };
  });

  const styledSwitches = switches.map((sw, i) => {
    const idx = linkOrder.get(String(sw.linkId ?? sw.id)) ?? (plates.length + i);
    return {
      id: sw.id ?? `switch-${i}`,
      x: sw.x ?? 0,
      y: sw.y ?? 0,
      linkId: String(sw.linkId ?? sw.id ?? 'K'),
      latched: !!(sw.latched ?? sw.active),
      style: getLinkStyle(idx, { color: '#ffd166', ...sw }),
    };
  });

  const styledGates = gates.map((g, i) => {
    const reqPlates = Array.isArray(g.requiresPlates) ? g.requiresPlates.map(String) : [];
    const reqSwitches = Array.isArray(g.requiresSwitches) ? g.requiresSwitches.map(String) : [];
    const requiresMelody = g.requiresMelody === true;
    const primaryLink = reqPlates[0] ?? reqSwitches[0] ?? String(g.linkId ?? g.id ?? 'a');
    const idx = linkOrder.get(primaryLink) ?? i;
    return {
      id: g.id ?? `gate-${i}`,
      x: g.x ?? 0,
      y: g.y ?? 0,
      linkId: primaryLink,
      requiresPlates: reqPlates,
      requiresSwitches: reqSwitches,
      requiresMelody,
      open: !!(g.open ?? g.isOpen),
      closingSoon: !!(g.closingSoon ?? g.flicker),
      style: requiresMelody && reqPlates.length === 0 && reqSwitches.length === 0
        ? { color: '#ffd166', glow: 'rgba(255, 209, 102, 0.55)', glyph: 'bell', pips: melody.length || 3 }
        : getLinkStyle(idx, g),
    };
  });

  const styledBells = bells.map((b, i) => {
    const note = String(b.note ?? b.id ?? 'C').toUpperCase();
    return {
      id: b.id ?? `bell-${i}`,
      note,
      x: b.x ?? 0,
      y: b.y ?? 0,
      style: getBellStyle(note),
    };
  });

  const hazards = getHazardState(level.hazards || [], tick ?? sim.tick ?? 0);

  return {
    screen,
    lives: Number.isInteger(sim.lives) ? sim.lives : 5,
    maxLives: Number.isInteger(sim.maxLives) ? sim.maxLives : 5,
    hazards,
    levelIndex: raw.levelIndex ?? 0,
    treeTier: raw.treeTier ?? (screen === 'victory' ? 3 : raw.levelIndex ?? 0),
    gridWidth,
    gridHeight,
    cells,
    start: derivedStart,
    exit: derivedExit ? { x: derivedExit.x, y: derivedExit.y, unlocked: derivedExit.unlocked !== false } : null,
    player: raw.player || (derivedStart ? { x: derivedStart.x, y: derivedStart.y, dir: 'down' } : null),
    echoes: echoes.map((e, i) => ({
      id: e.id ?? `echo-${i}`,
      index: e.index ?? i,
      x: e.x ?? 0,
      y: e.y ?? 0,
      dir: e.dir || 'down',
      finished: !!(e.finished ?? e.resting),
      active: e.active !== false,
    })),
    plates: styledPlates,
    switches: styledSwitches,
    bells: styledBells,
    melody,
    melodyProgress,
    gates: styledGates,
  };
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Compute board placement strictly inside the unobstructed viewport rectangle
 * left over after reserving space for HUD bars and the Santa dialogue panel.
 */
export function computeBoardLayout(viewportW, viewportH, gridW, gridH, insets = {}) {
  const width = Math.max(1, Number(viewportW) || 1);
  const height = Math.max(1, Number(viewportH) || 1);
  const cols = Math.max(1, Number(gridW) || 1);
  const rows = Math.max(1, Number(gridH) || 1);

  const inTop = Math.max(0, Number(insets.top) || 0);
  const inRight = Math.max(0, Number(insets.right) || 0);
  const inBottom = Math.max(0, Number(insets.bottom) || 0);
  const inLeft = Math.max(0, Number(insets.left) || 0);

  const baseTop = Math.max(64, height * 0.11);
  const baseBottom = Math.max(68, height * 0.11);
  const baseSide = Math.max(16, Math.min(48, width * 0.04));

  // Clamp total reserved space so even extreme viewports retain a visible board.
  const padTop = Math.min(height * 0.42, Math.max(baseTop, inTop > 0 ? inTop + 12 : baseTop));
  const padBottom = Math.min(height * 0.56, Math.max(baseBottom, inBottom > 0 ? inBottom + 12 : baseBottom));
  const padLeft = Math.min(width * 0.35, Math.max(baseSide, inLeft > 0 ? inLeft + 14 : baseSide));
  const padRight = Math.min(width * 0.42, Math.max(baseSide, inRight > 0 ? inRight + 14 : baseSide));

  const availW = Math.max(120, width - padLeft - padRight);
  const availH = Math.max(96, height - padTop - padBottom);

  const maxTile = 84;
  const minTile = 16;
  const rawTile = Math.floor(Math.min(availW / cols, availH / rows));
  const tileSize = Math.max(minTile, Math.min(maxTile, rawTile));

  const boardW = tileSize * cols;
  const boardH = tileSize * rows;
  const offsetX = Math.floor(padLeft + (availW - boardW) / 2);
  const offsetY = Math.floor(padTop + (availH - boardH) / 2);

  return {
    tileSize,
    offsetX,
    offsetY,
    boardW,
    boardH,
    safeRect: {
      left: padLeft,
      top: padTop,
      right: width - padRight,
      bottom: height - padBottom,
      width: availW,
      height: availH,
    },
  };
}

export function createRenderer(canvas, options = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new Error('createRenderer requires a valid HTMLCanvasElement');
  }

  const ctx = canvas.getContext('2d');
  const effects = createEffects();

  // Offscreen static background cache
  const bgCanvas = document.createElement('canvas');
  const bgCtx = bgCanvas.getContext('2d');
  let bgCacheKey = '';

  // Reduced-motion detection & override (supports Settings toggle via localStorage + custom event)
  const motionQuery = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  const readStoredReducedMotion = () => {
    try {
      const v = window.localStorage?.getItem('echoes-of-christmas-reduced-motion');
      if (v === '1') return true;
      if (v === '0') return false;
    } catch { /* ignore */ }
    return null;
  };
  let reducedMotion = options.reducedMotion ?? readStoredReducedMotion() ?? !!motionQuery?.matches;
  effects.setReducedMotion(reducedMotion);

  // Viewport sizing
  let width = 1280;
  let height = 720;
  let dpr = 1;

  // Board layout geometry (computed from viewport, grid size & UI safe insets)
  let uiInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  let layout = { tileSize: 56, offsetX: 0, offsetY: 0, boardW: 0, boardH: 0 };
  let treeAnchor = { x: 640, y: 500, height: 280 };

  // Dynamic state
  let state = DEFAULT_TITLE_STATE;
  let stars = [];

  // Visual interpolation maps (strictly separated from simulation state)
  const actorVisuals = new Map();
  const plateAnim = new Map(); // id -> 0..1 depressed
  const gateAnim = new Map();  // id -> 0..1 open progress
  const bellSwing = new Map(); // id -> 0..1 swing energy
  let prevEchoCount = 0;
  let prevLevelKey = '';
  let prevPlateStates = new Map();
  let prevGateStates = new Map();
  let prevActorCoords = new Map();
  let prevMelodyProgress = 0;

  let victoryGlow = 0;
  let targetVictoryGlow = 0;
  let villageWindows = [];
  let windowGlow = 0;
  let targetWindowGlow = 0;
  let lightsReveal = 1;
  let lightsRevealTimer = 0;
  let lastCelebratedKey = '';

  let rafId = null;
  let lastTimestamp = 0;
  let elapsed = 0;
  let destroyed = false;

  // Subtle dashboard parallax (desktop mouse-follow; auto-disabled under reduced motion)
  const coarsePointer = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(hover: none) and (pointer: coarse)').matches
    : false;
  let targetParallaxX = 0;
  let targetParallaxY = 0;
  let parallaxX = 0;
  let parallaxY = 0;

  function buildStars() {
    const rand = seededRandom(90817263 + Math.round(width) + Math.round(height));
    const count = Math.min(70, Math.max(24, Math.floor(width / 22)));
    stars = [];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rand() * width,
        y: rand() * height * 0.56,
        r: 0.9 + rand() * 1.6,
        alpha: 0.35 + rand() * 0.65,
        speed: 0.8 + rand() * 2.1,
        phase: rand() * Math.PI * 2,
        warm: rand() > 0.72,
        sparkle: rand() > 0.78,
      });
    }
  }

  function computeLayout() {
    const isVista = state.screen === 'title' || state.screen === 'victory' || state.gridWidth === 0 || state.gridHeight === 0;
    if (isVista) {
      treeAnchor = {
        x: state.screen === 'title' && width >= 900 ? width * 0.68 : width * 0.5,
        y: height * (state.screen === 'victory' ? 0.79 : 0.80),
        height: Math.max(180, Math.min(height * 0.60, width * 0.34)),
      };
      layout = { tileSize: 52, offsetX: width * 0.5, offsetY: height * 0.5, boardW: 0, boardH: 0 };
      return;
    }

    // Compute board strictly inside the unobstructed region outside HUD & Santa dialogue panel.
    const nextLayout = computeBoardLayout(
      width,
      height,
      state.gridWidth,
      state.gridHeight,
      uiInsets,
    );
    const { tileSize, offsetX, offsetY, boardW, boardH } = nextLayout;
    layout = { tileSize, offsetX, offsetY, boardW, boardH };

    // Tuck The Great Everlight behind/beside the board without invading the UI rail.
    const treeH = Math.max(96, Math.min(height * 0.28, offsetY * 1.65));
    const hasSideSpace = offsetX > 150;
    treeAnchor = hasSideSpace
      ? { x: Math.max(88, offsetX * 0.48), y: offsetY + boardH * 0.45, height: Math.min(260, height * 0.40) }
      : { x: offsetX + boardW * 0.5, y: Math.max(treeH + 10, offsetY + 6), height: treeH };
  }

  function tileToWorld(gx, gy) {
    return {
      x: layout.offsetX + (gx + 0.5) * layout.tileSize,
      y: layout.offsetY + (gy + 0.5) * layout.tileSize,
    };
  }

  function ensureBackdropCache() {
    const isVista = state.screen === 'title' || state.screen === 'victory' || state.gridWidth === 0;
    const key = `${width}x${height}@${dpr}|${isVista ? 'vista' : 'play'}|t${state.treeTier}`;
    if (key === bgCacheKey) return;
    bgCacheKey = key;

    bgCanvas.width = Math.max(1, Math.floor(width * dpr));
    bgCanvas.height = Math.max(1, Math.floor(height * dpr));
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bgCtx.clearRect(0, 0, width, height);

    const meta = drawStaticBackdrop(bgCtx, width, height, {
      seed: 20261225 + (isVista ? 0 : 77),
      treeTier: state.treeTier,
      isTitle: isVista,
    });
    effects.setChimneys(meta.chimneys);
    villageWindows = Array.isArray(meta.windows) ? meta.windows : [];
  }

  function updateSize() {
    const rect = canvas.parentElement?.getBoundingClientRect() || canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth || 1280));
    const h = Math.max(240, Math.floor(rect.height || window.innerHeight || 720));
    dpr = Math.min(2, window.devicePixelRatio || 1);

    if (w !== width || h !== height || canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      width = w;
      height = h;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgCacheKey = '';
      buildStars();
      computeLayout();
      effects.resize(width, height);
      ensureBackdropCache();
    }
  }

  function syncActorVisual(key, targetX, targetY, dir, isEcho, tintColor) {
    const existing = actorVisuals.get(key);
    if (!existing) {
      actorVisuals.set(key, {
        fromX: targetX,
        fromY: targetY,
        x: targetX,
        y: targetY,
        targetX,
        targetY,
        dir,
        progress: 1,
        hop: 0,
      });
      return;
    }

    if (existing.targetX !== targetX || existing.targetY !== targetY) {
      // Detect large jump (rewind/teleport) vs adjacent tile step
      const dist = Math.hypot(targetX - existing.targetX, targetY - existing.targetY);
      const prevWorld = tileToWorld(existing.targetX, existing.targetY);
      if (dist <= 1.5 && state.gridWidth > 0) {
        effects.addFootprint(prevWorld.x, prevWorld.y + layout.tileSize * 0.2, isEcho, tintColor, dir);
        effects.spawnStepPuff(prevWorld.x, prevWorld.y + layout.tileSize * 0.22, isEcho, tintColor);
      }
      existing.fromX = existing.x;
      existing.fromY = existing.y;
      existing.targetX = targetX;
      existing.targetY = targetY;
      existing.progress = dist > 2.5 || reducedMotion ? 1 : 0;
      if (dist > 2.5) {
        existing.x = targetX;
        existing.y = targetY;
      }
    }
    if (dir) existing.dir = dir;
  }

  function runLevelCelebration(levelIndexOverride) {
    const idx = levelIndexOverride ?? state.levelIndex ?? 0;
    const key = `levelComplete:${idx}`;
    if (lastCelebratedKey === key) return;
    lastCelebratedKey = key;

    const isChoir = state.bells.length > 0 || state.melody.length > 0;
    const targetTreeX = treeAnchor.x;
    const targetTreeY = treeAnchor.y - treeAnchor.height * 0.55;

    targetVictoryGlow = isChoir ? 0.85 : 0.62;
    targetWindowGlow = isChoir ? 0.92 : 0.78;
    lightsReveal = reducedMotion ? 1 : 0.05;
    lightsRevealTimer = reducedMotion ? 0 : (isChoir ? 1.85 : 1.55);

    effects.setWarmScreenGlow(isChoir ? 0.72 : 0.58);
    effects.triggerGoldenSnow(isChoir ? 5.2 : 4.0);
    effects.spawnRisingStars(isChoir ? 18 : 12, width * 0.5, height * 0.72, width * 0.68);

    const origin = state.exit ? tileToWorld(state.exit.x, state.exit.y) : { x: width / 2, y: height / 2 };
    effects.spawnTreeRibbon(origin.x, origin.y, targetTreeX, targetTreeY, '#ffd978');

    if (isChoir && state.bells.length > 0) {
      const order = ['C', 'G', 'E'];
      const sorted = [...state.bells].sort(
        (a, b) => (order.indexOf(a.note) + 10) % 10 - (order.indexOf(b.note) + 10) % 10
      );
      sorted.forEach((b, i) => {
        bellSwing.set(b.id, 1);
        const bp = tileToWorld(b.x, b.y);
        effects.spawnBellRipple(bp.x, bp.y, b.style.color);
        effects.spawnMusicNotes(bp.x, bp.y, targetTreeX, treeAnchor.y - treeAnchor.height * (0.28 + i * 0.24), 3, b.style.color);
      });
      const choirGate = state.gates.find((g) => g.requiresMelody);
      if (choirGate) {
        const gp = tileToWorld(choirGate.x, choirGate.y);
        effects.spawnMelodyCompleteBloom(gp.x, gp.y);
      }
    }
  }

  function runVictoryCelebration() {
    const key = 'victory';
    if (lastCelebratedKey === key) return;
    lastCelebratedKey = key;

    targetVictoryGlow = 1;
    targetWindowGlow = 1;
    lightsReveal = reducedMotion ? 1 : 0.08;
    lightsRevealTimer = reducedMotion ? 0 : 2.1;

    effects.setCelebrating(true);
    effects.setWarmScreenGlow(0.88);
    effects.triggerGoldenSnow(7.0);
    effects.spawnRisingStars(26, width * 0.5, height * 0.78, width * 0.80);
    effects.spawnConfettiBurst(width * 0.5, height * 0.28, 42);
    effects.spawnTreeRibbon(width * 0.22, height * 0.72, treeAnchor.x, treeAnchor.y - treeAnchor.height * 0.94, '#ffd978');
    effects.spawnTreeRibbon(width * 0.78, height * 0.72, treeAnchor.x, treeAnchor.y - treeAnchor.height * 0.94, '#7ce8ff');
    effects.spawnMelodyCompleteBloom(treeAnchor.x, treeAnchor.y - treeAnchor.height * 0.52);
  }
  function setState(rawState) {
    const next = normalizeState(rawState);
    state = next;

    const levelKey = `${next.levelIndex}|${next.gridWidth}x${next.gridHeight}`;
    const levelChanged = levelKey !== prevLevelKey;
    if (levelChanged) {
      prevLevelKey = levelKey;
      actorVisuals.clear();
      plateAnim.clear();
      gateAnim.clear();
      bellSwing.clear();
      prevPlateStates.clear();
      prevGateStates.clear();
      prevActorCoords.clear();
      prevMelodyProgress = next.melodyProgress ?? 0;
      prevEchoCount = next.echoes.length;
      effects.clearGameplayTrails();
    }

    computeLayout();
    ensureBackdropCache();

    // Trigger each celebration strictly once when entering solved / victory
    if (next.screen === 'victory') {
      runVictoryCelebration();
    } else if (next.screen === 'levelComplete') {
      runLevelCelebration(next.levelIndex);
    } else {
      lastCelebratedKey = '';
      targetVictoryGlow = 0;
      targetWindowGlow = 0;
      lightsReveal = 1;
      lightsRevealTimer = 0;
      effects.resetCelebrations();
    }

    // Auto-detect echo spawn on rewind
    if (!levelChanged && next.echoes.length > prevEchoCount) {
      const startTile = next.start || next.player;
      if (startTile && next.gridWidth > 0) {
        const sp = tileToWorld(startTile.x, startTile.y);
        const tint = getEchoTint(next.echoes.length - 1);
        effects.triggerRewind(0.35);
        effects.spawnEchoRipple(sp.x, sp.y, tint.main);
      }
    }
    prevEchoCount = next.echoes.length;

    // Sync actor visual positions
    if (next.player) {
      syncActorVisual('player', next.player.x, next.player.y, next.player.dir || 'down', false, '#f6c453');
    }
    const activeIds = new Set(['player']);
    next.echoes.forEach((echo, idx) => {
      const id = String(echo.id ?? `echo-${idx}`);
      activeIds.add(id);
      const tint = getEchoTint(echo.index ?? idx);
      syncActorVisual(id, echo.x, echo.y, echo.dir || 'down', true, tint.main);
    });
    for (const key of actorVisuals.keys()) {
      if (!activeIds.has(key)) actorVisuals.delete(key);
    }

    // Auto-detect plate & gate transitions for responsive juice
    for (const p of next.plates) {
      const wasActive = prevPlateStates.get(p.id);
      if (wasActive !== undefined && wasActive !== p.active && next.gridWidth > 0) {
        const wp = tileToWorld(p.x, p.y);
        effects.spawnPlateBurst(wp.x, wp.y, p.active, p.style.color);
      }
      prevPlateStates.set(p.id, p.active);
      if (!plateAnim.has(p.id)) plateAnim.set(p.id, p.active ? 1 : 0);
    }

    for (const g of next.gates) {
      const wasOpen = prevGateStates.get(g.id);
      if (wasOpen !== undefined && wasOpen !== g.open && next.gridWidth > 0) {
        const wg = tileToWorld(g.x, g.y);
        effects.spawnGateBurst(wg.x, wg.y, g.open, g.style.color);
      }
      prevGateStates.set(g.id, g.open);
      if (!gateAnim.has(g.id)) gateAnim.set(g.id, g.open ? 1 : 0);
    }

    // Auto-detect bell rings & melody progress transitions for visual ripples
    if (!levelChanged && next.bells.length > 0 && next.gridWidth > 0) {
      const nextActors = new Map();
      if (next.player) nextActors.set('player', `${next.player.x},${next.player.y}`);
      next.echoes.forEach((echo, idx) => {
        nextActors.set(String(echo.id ?? `echo-${idx}`), `${echo.x},${echo.y}`);
      });

      const bellAtCoord = new Map(next.bells.map((b) => [`${b.x},${b.y}`, b]));
      const rungThisSync = new Set();
      for (const [id, coord] of nextActors.entries()) {
        const prevCoord = prevActorCoords.get(id);
        if (prevCoord !== undefined && prevCoord !== coord) {
          const bell = bellAtCoord.get(coord);
          if (bell && !rungThisSync.has(bell.id)) {
            rungThisSync.add(bell.id);
            bellSwing.set(bell.id, 1);
            const bp = tileToWorld(bell.x, bell.y);
            effects.spawnBellRipple(bp.x, bp.y, bell.style.color);
          }
        }
      }
      prevActorCoords = nextActors;

      const curProg = next.melodyProgress ?? 0;
      const melodyGate = next.gates.find((g) => g.requiresMelody);
      if (melodyGate && curProg !== prevMelodyProgress) {
        const gp = tileToWorld(melodyGate.x, melodyGate.y);
        if (next.melody.length > 0 && curProg >= next.melody.length && prevMelodyProgress < next.melody.length) {
          effects.spawnMelodyCompleteBloom(gp.x, gp.y);
          effects.spawnConfettiBurst(gp.x, gp.y - 12, 20);
        } else if (curProg < prevMelodyProgress && prevMelodyProgress > 0) {
          effects.spawnMelodyResetWave(gp.x, gp.y);
        }
      }
      prevMelodyProgress = curProg;
    } else if (next.bells.length > 0) {
      const initActors = new Map();
      if (next.player) initActors.set('player', `${next.player.x},${next.player.y}`);
      next.echoes.forEach((echo, idx) => {
        initActors.set(String(echo.id ?? `echo-${idx}`), `${echo.x},${echo.y}`);
      });
      prevActorCoords = initActors;
      prevMelodyProgress = next.melodyProgress ?? 0;
    }
  }

  /**
   * Optional explicit visual event triggers from game controller.
   */
  function triggerEvent(type, payload = {}) {
    switch (type) {
      case 'echoSpawn': {
        const pt = payload.x !== undefined && payload.y !== undefined
          ? tileToWorld(payload.x, payload.y)
          : { x: width / 2, y: height / 2 };
        const tint = getEchoTint(payload.echoIndex ?? 0);
        effects.spawnEchoRipple(pt.x, pt.y, tint.main);
        break;
      }
      case 'rewind': {
        effects.triggerRewind(payload.duration ?? 0.36);
        break;
      }
      case 'plateToggle': {
        const pt = tileToWorld(payload.x ?? 0, payload.y ?? 0);
        effects.spawnPlateBurst(pt.x, pt.y, payload.active !== false, payload.color || '#f6c453');
        break;
      }
      case 'gateToggle': {
        const pt = tileToWorld(payload.x ?? 0, payload.y ?? 0);
        effects.spawnGateBurst(pt.x, pt.y, payload.open !== false, payload.color || '#f6c453');
        break;
      }
      case 'bellRung': {
        if (payload.bellId !== undefined) bellSwing.set(payload.bellId, 1);
        const pt = tileToWorld(payload.x ?? 0, payload.y ?? 0);
        const bStyle = getBellStyle(payload.note);
        effects.spawnBellRipple(pt.x, pt.y, bStyle.color);
        break;
      }
      case 'levelComplete': {
        if (payload.treeTier !== undefined && payload.treeTier !== state.treeTier) {
          state = { ...state, treeTier: payload.treeTier };
          bgCacheKey = '';
          ensureBackdropCache();
        }
        runLevelCelebration(state.levelIndex);
        break;
      }
      case 'victory': {
        runVictoryCelebration();
        break;
      }
      default:
        break;
    }
  }

  function setReducedMotion(value) {
    reducedMotion = !!value;
    effects.setReducedMotion(reducedMotion);
  }

  function updateVisuals(dt) {
    victoryGlow += (targetVictoryGlow - victoryGlow) * Math.min(1, dt * 2.4);
    windowGlow += (targetWindowGlow - windowGlow) * Math.min(1, dt * 2.0);
    if (lightsRevealTimer > 0) {
      lightsReveal = Math.min(1, lightsReveal + dt / lightsRevealTimer);
      if (lightsReveal >= 1) lightsRevealTimer = 0;
    }

    // Smooth subtle parallax only on title/victory vistas (never moves gameplay board!)
    if (reducedMotion || (state.screen !== 'title' && state.screen !== 'victory')) {
      targetParallaxX = 0;
      targetParallaxY = 0;
    } else if (coarsePointer) {
      targetParallaxX = Math.sin(elapsed * 0.28) * 0.35;
      targetParallaxY = Math.cos(elapsed * 0.21) * 0.2;
    }
    const pLerp = Math.min(1, dt * 3.8);
    parallaxX += (targetParallaxX - parallaxX) * pLerp;
    parallaxY += (targetParallaxY - parallaxY) * pLerp;

    // Advance actor glide animations
    const stepSpeed = reducedMotion ? 100 : 7.5;
    for (const v of actorVisuals.values()) {
      if (v.progress < 1) {
        v.progress = Math.min(1, v.progress + dt * stepSpeed);
        const eased = easeOutCubic(v.progress);
        v.x = v.fromX + (v.targetX - v.fromX) * eased;
        v.y = v.fromY + (v.targetY - v.fromY) * eased;
        v.hop = Math.sin(v.progress * Math.PI);
      } else {
        v.x = v.targetX;
        v.y = v.targetY;
        v.hop = 0;
      }
    }

    // Advance plate depression springs
    for (const p of state.plates) {
      const target = p.active ? 1 : 0;
      const cur = plateAnim.get(p.id) ?? target;
      plateAnim.set(p.id, cur + (target - cur) * Math.min(1, dt * 12));
    }

    // Advance gate open animations
    for (const g of state.gates) {
      const target = g.open ? 1 : 0;
      const cur = gateAnim.get(g.id) ?? target;
      gateAnim.set(g.id, cur + (target - cur) * Math.min(1, dt * 8.5));
    }

    // Decay bell swing oscillations
    for (const [id, energy] of bellSwing.entries()) {
      const nextEnergy = Math.max(0, energy - dt * 1.45);
      if (nextEnergy <= 0.001) bellSwing.delete(id);
      else bellSwing.set(id, nextEnergy);
    }

    effects.update(dt, elapsed);
  }

  function drawBoard(ctx) {
    const { tileSize, offsetX, offsetY, boardW, boardH } = layout;
    if (state.gridWidth <= 0 || state.gridHeight <= 0) return;

    // Board outer frosted brass frame & drop shadow
    ctx.save();
    ctx.fillStyle = 'rgba(4, 9, 22, 0.56)';
    drawRoundedRect(ctx, offsetX - 10, offsetY - 6, boardW + 20, boardH + 22, 16);
    ctx.fill();

    const frameGrad = ctx.createLinearGradient(offsetX, offsetY, offsetX, offsetY + boardH);
    frameGrad.addColorStop(0, 'rgba(24, 38, 66, 0.92)');
    frameGrad.addColorStop(1, 'rgba(13, 22, 42, 0.95)');
    ctx.fillStyle = frameGrad;
    drawRoundedRect(ctx, offsetX - 8, offsetY - 8, boardW + 16, boardH + 16, 14);
    ctx.fill();

    ctx.strokeStyle = 'rgba(232, 198, 122, 0.36)';
    ctx.lineWidth = 1.6;
    drawRoundedRect(ctx, offsetX - 8, offsetY - 8, boardW + 16, boardH + 16, 14);
    ctx.stroke();
    ctx.restore();

    // 1. Floor tiles
    for (let y = 0; y < state.gridHeight; y++) {
      for (let x = 0; x < state.gridWidth; x++) {
        const px = offsetX + x * tileSize;
        const py = offsetY + y * tileSize;
        const isStart = state.start && state.start.x === x && state.start.y === y;
        drawFloorTile(ctx, px, py, tileSize, (x + y) % 2 === 1, isStart);
      }
    }

    // 2. Link threads connecting plates & lantern switches to gates
    const plateById = new Map(state.plates.map((p) => [String(p.id), p]));
    const switchById = new Map((state.switches || []).map((sw) => [String(sw.id), sw]));

    for (const g of state.gates) {
      const gPos = tileToWorld(g.x, g.y);
      if (g.requiresPlates?.length || g.requiresSwitches?.length) {
        for (const pid of g.requiresPlates) {
          const p = plateById.get(String(pid));
          if (p) drawLinkThread(ctx, tileToWorld(p.x, p.y), gPos, p.style, p.active, elapsed, reducedMotion);
        }
        for (const sid of g.requiresSwitches) {
          const sw = switchById.get(String(sid));
          if (sw) drawLinkThread(ctx, tileToWorld(sw.x, sw.y), gPos, sw.style, sw.latched, elapsed, reducedMotion);
        }
        if (g.requiresMelody && state.bells?.length) {
          const completedNotes = new Set(state.melody.slice(0, state.melodyProgress));
          for (const b of state.bells) {
            drawLinkThread(ctx, tileToWorld(b.x, b.y), gPos, b.style, completedNotes.has(b.note), elapsed, reducedMotion);
          }
        }
      } else if (g.requiresMelody && state.bells?.length) {
        const completedNotes = new Set(state.melody.slice(0, state.melodyProgress));
        for (const b of state.bells) {
          drawLinkThread(ctx, tileToWorld(b.x, b.y), gPos, b.style, completedNotes.has(b.note), elapsed, reducedMotion);
        }
      } else {
        for (const p of state.plates) {
          if (p.linkId === g.linkId) {
            drawLinkThread(ctx, tileToWorld(p.x, p.y), gPos, p.style, p.active, elapsed, reducedMotion);
          }
        }
      }
    }

    // 3. Pressure plates
    for (const p of state.plates) {
      const pt = tileToWorld(p.x, p.y);
      drawPressurePlate(ctx, pt.x, pt.y, tileSize, p.style, p.active, plateAnim.get(p.id) ?? 0, elapsed, reducedMotion);
    }

    // 3b. Lantern latch switches ("K")
    for (const sw of state.switches || []) {
      const st = tileToWorld(sw.x, sw.y);
      drawLanternSwitch(ctx, st.x, st.y, tileSize, sw.latched, elapsed, reducedMotion);
    }

    // 3c. Echo Choir musical bells (drawn on their exact grid squares)
    const melody = state.melody || [];
    const progress = state.melodyProgress ?? 0;
    const completedSet = new Set(melody.slice(0, progress));
    const nextNote = progress < melody.length ? melody[progress] : null;
    for (const b of state.bells || []) {
      const bt = tileToWorld(b.x, b.y);
      drawMusicalBell(ctx, bt.x, bt.y, tileSize, {
        note: b.note,
        time: elapsed,
        swing: bellSwing.get(b.id) ?? 0,
        isLit: completedSet.has(b.note),
        isNext: nextNote === b.note,
        reducedMotion,
      });
    }

    // 3d. Upcoming ice-ball danger warnings (1 turn ahead)
    for (const h of state.hazards || []) {
      if (!h.willMoveNextTurn) continue;
      const wx = offsetX + h.nextX * tileSize;
      const wy = offsetY + h.nextY * tileSize;
      const pulse = reducedMotion ? 0.55 : 0.45 + 0.3 * Math.sin(elapsed * 5.2);
      ctx.save();
      ctx.fillStyle = `rgba(126, 224, 255, ${0.18 * pulse})`;
      ctx.strokeStyle = `rgba(170, 240, 255, ${0.78 * pulse})`;
      ctx.lineWidth = Math.max(1.5, tileSize * 0.045);
      drawRoundedRect(ctx, wx + 4, wy + 4, tileSize - 8, tileSize - 8, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = `rgba(224, 248, 255, ${0.88 * pulse})`;
      ctx.font = `700 ${Math.max(10, Math.round(tileSize * 0.28))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', wx + tileSize * 0.5, wy + tileSize * 0.5);
      ctx.restore();
    }

    // 4. Star Socket exit
    if (state.exit) {
      const ep = tileToWorld(state.exit.x, state.exit.y);
      drawStarSocket(ctx, ep.x, ep.y, tileSize, elapsed, state.exit.unlocked, reducedMotion);
    }

    // 5. Fading footprints in snow
    effects.drawFootprints(ctx);

    // 6. Depth-sorted layer: walls, trees, gates, echoes, and Nell
    const drawList = [];

    for (let y = 0; y < state.gridHeight; y++) {
      const row = state.cells[y] || [];
      for (let x = 0; x < state.gridWidth; x++) {
        const cell = row[x];
        if (cell === '#' || cell === 'wall' || cell === 'house') {
          drawList.push({
            sortY: y,
            draw: () => drawWallTile(ctx, offsetX + x * tileSize, offsetY + y * tileSize, tileSize, (x * 7 + y * 13) % 11),
          });
        } else if ((cell === 'T' || cell === 'tree') && !(state.exit && state.exit.x === x && state.exit.y === y)) {
          drawList.push({
            sortY: y + 0.05,
            draw: () => drawTreeTile(ctx, offsetX + x * tileSize, offsetY + y * tileSize, tileSize, elapsed, x + y * 3, reducedMotion),
          });
        }
      }
    }

    for (const g of state.gates) {
      drawList.push({
        sortY: g.y + 0.02,
        draw: () => drawBrassGate(
          ctx,
          offsetX + g.x * tileSize,
          offsetY + g.y * tileSize,
          tileSize,
          g.style,
          gateAnim.get(g.id) ?? 0,
          g.closingSoon,
          elapsed,
          reducedMotion
        ),
      });
    }

    state.echoes.forEach((echo, idx) => {
      const id = String(echo.id ?? `echo-${idx}`);
      const vis = actorVisuals.get(id) || { x: echo.x, y: echo.y, dir: echo.dir, hop: 0 };
      drawList.push({
        sortY: vis.y + 0.12,
        draw: () => {
          const wp = tileToWorld(vis.x, vis.y);
          drawFrostEcho(ctx, wp.x, wp.y, tileSize, {
            dir: vis.dir,
            time: elapsed,
            hop: vis.hop,
            echoIndex: echo.index ?? idx,
            finished: echo.finished,
            reducedMotion,
          });
        },
      });
    });

    if (state.player) {
      const vis = actorVisuals.get('player') || { x: state.player.x, y: state.player.y, dir: state.player.dir, hop: 0 };
      drawList.push({
        sortY: vis.y + 0.25,
        draw: () => {
          const wp = tileToWorld(vis.x, vis.y);
          drawNell(ctx, wp.x, wp.y, tileSize, {
            dir: vis.dir,
            time: elapsed,
            hop: vis.hop,
            moving: vis.progress < 1,
            reducedMotion,
          });
        },
      });
    }

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) item.draw();

    // Rolling ice-ball hazards
    for (const h of state.hazards || []) {
      const hp = tileToWorld(h.x, h.y);
      const r = tileSize * 0.33;
      const spin = reducedMotion ? 0 : elapsed * 2.4;
      ctx.save();
      ctx.translate(hp.x, hp.y);
      const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.45);
      glow.addColorStop(0, 'rgba(165, 238, 255, 0.45)');
      glow.addColorStop(1, 'rgba(165, 238, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      const body = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.12, 0, 0, r);
      body.addColorStop(0, '#ffffff');
      body.addColorStop(0.5, '#b6ecff');
      body.addColorStop(1, '#4ca6d8');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(235, 252, 255, 0.85)';
      ctx.lineWidth = Math.max(1.2, tileSize * 0.03);
      ctx.stroke();

      ctx.rotate(spin);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.58, 0.2, 1.8);
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderFrame() {
    const isVista = state.screen === 'title' || state.screen === 'victory' || state.gridWidth === 0;
    const useParallax = isVista && !reducedMotion;
    const px = useParallax ? parallaxX : 0;
    const py = useParallax ? parallaxY : 0;

    // 1. Static cached village sky, moon, ridges, cottages (subtle overscale for parallax edges)
    ctx.save();
    if (useParallax) {
      ctx.translate(-px * 12 - 14, -py * 7 - 9);
      ctx.drawImage(bgCanvas, 0, 0, width + 28, height + 18);
    } else {
      ctx.drawImage(bgCanvas, 0, 0, width, height);
    }
    ctx.restore();

    // 1b. Live warm glow pulse over cottage windows during celebrations
    ctx.save();
    if (useParallax) ctx.translate(-px * 12, -py * 7);
    drawWindowGlowOverlay(ctx, villageWindows, windowGlow, elapsed, reducedMotion);
    ctx.restore();

    // 2. Animated aurora ribbons & twinkling stars
    ctx.save();
    if (useParallax) ctx.translate(-px * 5, -py * 3);
    drawAurora(ctx, width, height, elapsed, 0.9 + victoryGlow * 0.65, reducedMotion);
    drawTwinklingStars(ctx, stars, elapsed, reducedMotion);
    ctx.restore();

    // 3. Chimney smoke behind foreground elements
    ctx.save();
    if (useParallax) ctx.translate(-px * 12, -py * 7);
    effects.drawBackgroundEffects(ctx);
    ctx.restore();

    // 4. Upper festive fairy-light garlands framing the village sky
    if (isVista || victoryGlow > 0.1) {
      const garlandBoost = Math.min(3, state.treeTier + (victoryGlow > 0.2 ? 1 : 0));
      ctx.save();
      if (useParallax) ctx.translate(-px * 16, -py * 9);
      drawGarland(ctx, -16, height * 0.10, width * 0.28, height * 0.04, 8, elapsed, garlandBoost, reducedMotion);
      drawGarland(ctx, width * 0.72, height * 0.04, width + 16, height * 0.11, 8, elapsed, garlandBoost, reducedMotion);
      ctx.restore();
    }

    // 5. Soft golden halo behind the Great Everlight on vistas
    if (isVista) {
      const pulse = reducedMotion ? 1 : (0.94 + Math.sin(elapsed * 1.45) * 0.06);
      const glowR = treeAnchor.height * 0.92 * pulse;
      const haloX = treeAnchor.x - px * 18;
      const haloY = treeAnchor.y - treeAnchor.height * 0.44 - py * 10;
      const halo = ctx.createRadialGradient(haloX, haloY, glowR * 0.08, haloX, haloY, glowR);
      halo.addColorStop(0, `rgba(255, 224, 134, ${0.22 + victoryGlow * 0.14})`);
      halo.addColorStop(0.55, 'rgba(246, 196, 83, 0.07)');
      halo.addColorStop(1, 'rgba(246, 196, 83, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(haloX, haloY, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Central Great Everlight & foreground characters (foreground parallax layer)
    ctx.save();
    if (useParallax) ctx.translate(-px * 18, -py * 10);
    drawGreatEverlight(ctx, treeAnchor.x, treeAnchor.y, treeAnchor.height, elapsed, state.treeTier, victoryGlow, reducedMotion, lightsReveal);

    // 7. On title screen, place Nell, Frost Echo & Santa admiring the Great Everlight!
    if (state.screen === 'title') {
      const charSize = Math.max(46, Math.min(72, width * 0.055));
      const baseY = treeAnchor.y + 8;
      drawFrostEcho(ctx, treeAnchor.x - treeAnchor.height * 0.44, baseY - 6, charSize, {
        dir: 'right',
        time: elapsed,
        echoIndex: 0,
        finished: true,
        reducedMotion,
      });
      drawNell(ctx, treeAnchor.x + treeAnchor.height * 0.40, baseY + 2, charSize, {
        dir: 'left',
        time: elapsed,
        reducedMotion,
      });
      // Santa stands warmly beside the glowing village tree greeting the player
      drawSanta(ctx, treeAnchor.x - treeAnchor.height * 0.68, baseY - 2, charSize * 1.12, {
        pose: getSantaPose() === 'idle' ? 'idle' : getSantaPose(),
        facing: 'right',
        time: elapsed,
        reducedMotion,
      });
    } else if (state.screen === 'victory') {
      // Choir gathered peacefully around the fully lit Great Everlight
      const charSize = Math.max(44, Math.min(68, width * 0.052));
      const baseY = treeAnchor.y + 10;
      drawFrostEcho(ctx, treeAnchor.x - treeAnchor.height * 0.62, baseY - 8, charSize * 0.94, {
        dir: 'right',
        time: elapsed,
        echoIndex: 0,
        finished: true,
        reducedMotion,
      });
      drawFrostEcho(ctx, treeAnchor.x - treeAnchor.height * 0.34, baseY + 6, charSize * 0.98, {
        dir: 'right',
        time: elapsed,
        echoIndex: 1,
        finished: true,
        reducedMotion,
      });
      drawFrostEcho(ctx, treeAnchor.x + treeAnchor.height * 0.36, baseY + 6, charSize * 0.98, {
        dir: 'left',
        time: elapsed,
        echoIndex: 2,
        finished: true,
        reducedMotion,
      });
      drawNell(ctx, treeAnchor.x + treeAnchor.height * 0.64, baseY - 6, charSize, {
        dir: 'left',
        time: elapsed,
        reducedMotion,
      });
      // Joyful Santa Victory Dance!
      drawSanta(ctx, treeAnchor.x - treeAnchor.height * 0.88, baseY - 2, charSize * 1.12, {
        pose: 'victoryDance',
        facing: 'right',
        time: elapsed,
        reducedMotion,
      });
    }
    ctx.restore();

    if (state.screen !== 'title' && state.screen !== 'victory') {
      // Gameplay puzzle board (strictly crisp, zero parallax)
      drawBoard(ctx);

      // Draw living Santa on the right side only when the side dialogue rail is not occupying it.
      const rightSpace = width - (layout.offsetX + layout.boardW) - uiInsets.right;
      if (uiInsets.right < 40 && rightSpace > 125) {
        const santaSize = Math.max(58, Math.min(82, rightSpace * 0.56));
        const santaX = layout.offsetX + layout.boardW + rightSpace * 0.52;
        const santaY = layout.offsetY + layout.boardH * 0.54;
        const activePose = state.screen === 'levelComplete'
          ? (getSantaPose() === 'idle' ? 'dancing' : getSantaPose())
          : getSantaPose();
        drawSanta(ctx, santaX, santaY, santaSize, {
          pose: activePose,
          facing: 'left',
          time: elapsed,
          reducedMotion,
        });
      }
    }

    // 8. Foreground particles, ribbons, falling snow, rewind shimmer
    effects.drawForegroundEffects(ctx);

    // 9. Subtle vignette around screen edges on landing/victory vistas
    if (isVista) {
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        Math.min(width, height) * 0.34,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      vig.addColorStop(0, 'rgba(4, 10, 24, 0)');
      vig.addColorStop(1, 'rgba(3, 7, 18, 0.48)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }
  }

  function loop(ts) {
    if (destroyed) return;
    if (!lastTimestamp) lastTimestamp = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTimestamp) / 1000));
    lastTimestamp = ts;
    elapsed += dt;

    updateVisuals(dt);
    renderFrame();
    rafId = window.requestAnimationFrame(loop);
  }

  const resizeObserver = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => updateSize())
    : null;
  if (resizeObserver) {
    resizeObserver.observe(canvas.parentElement || canvas);
  }
  const onWindowResize = () => updateSize();
  window.addEventListener('resize', onWindowResize);

  const onPointerMove = (e) => {
    if (reducedMotion || coarsePointer || !width || !height) return;
    targetParallaxX = ((e.clientX / width) - 0.5) * 1.6;
    targetParallaxY = ((e.clientY / height) - 0.5) * 1.2;
  };
  const onPointerLeave = () => {
    targetParallaxX = 0;
    targetParallaxY = 0;
  };
  if (!coarsePointer) {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave, { passive: true });
  }

  const onMotionChange = (e) => {
    if (readStoredReducedMotion() === null) setReducedMotion(e.matches);
  };
  const onReducedMotionEvent = (e) => {
    setReducedMotion(Boolean(e?.detail?.reducedMotion));
  };
  motionQuery?.addEventListener?.('change', onMotionChange);
  window.addEventListener('eoc:reduced-motion', onReducedMotionEvent);

  // Initial sizing & start animation loop
  updateSize();
  rafId = window.requestAnimationFrame(loop);

  function setInsets(next = {}) {
    const clean = {
      top: Math.max(0, Math.round(Number(next.top) || 0)),
      right: Math.max(0, Math.round(Number(next.right) || 0)),
      bottom: Math.max(0, Math.round(Number(next.bottom) || 0)),
      left: Math.max(0, Math.round(Number(next.left) || 0)),
    };
    if (
      clean.top === uiInsets.top
      && clean.right === uiInsets.right
      && clean.bottom === uiInsets.bottom
      && clean.left === uiInsets.left
    ) {
      return;
    }
    uiInsets = clean;
    computeLayout();
    // Actor visuals store grid coordinates and convert via tileToWorld(),
    // so snapping in-flight interpolation keeps them aligned with the new bounds.
    for (const actor of actorVisuals.values()) {
      if (!actor) continue;
      actor.fromX = actor.targetX;
      actor.fromY = actor.targetY;
      actor.x = actor.targetX;
      actor.y = actor.targetY;
      actor.progress = 1;
    }
  }

  return {
    setState,
    setInsets,
    triggerEvent,
    setReducedMotion,
    resize: updateSize,
    getLayout: () => ({ ...layout }),
    destroy() {
      destroyed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('eoc:reduced-motion', onReducedMotionEvent);
      motionQuery?.removeEventListener?.('change', onMotionChange);
    },
  };
}
