/**
 * Echoes of Christmas — Procedural Art & Visual Identity Module
 *
 * Pure Canvas 2D drawing routines with zero external image dependencies.
 * Aesthetic: Layered paper-cut & painted-wood winter diorama, warm golden
 * cottage windows, glowing brass mechanisms, and cyan frost echoes against
 * a deep midnight-blue sky.
 */

export const PALETTE = Object.freeze({
  skyTop: '#050b18',
  skyMid: '#0b1831',
  skyHorizon: '#162d52',
  skyWarmHaze: 'rgba(255, 198, 108, 0.08)',
  auroraMint: 'rgba(92, 224, 216, 0.20)',
  auroraCyan: 'rgba(104, 196, 255, 0.16)',
  auroraGold: 'rgba(255, 222, 130, 0.10)',

  snowLight: '#eef5ff',
  snowMid: '#cfdcf0',
  snowShadow: '#8da4c8',
  snowDeep: '#586e96',

  pineDark: '#0f2c33',
  pineMid: '#184447',
  pineLight: '#255d59',

  woodDark: '#231c29',
  woodMid: '#3d2e3d',
  woodWarm: '#563c3e',
  roofDark: '#1a2742',

  windowCore: '#fff3c9',
  windowGlow: '#ffbe55',
  windowDeep: '#e0892a',

  brassLight: '#f8d77a',
  brassMid: '#cfa048',
  brassDark: '#7c5821',

  echoCore: '#e8fcff',
  echoLight: '#7ce8ff',
  echoMid: '#39b6e6',
  echoDeep: '#1a5d91',

  nellCoat: '#b83243',
  nellCoatDark: '#7c1c2b',
  nellScarf: '#f8eed4',
  nellSkin: '#f7d2bc',

  stoneLight: '#283d60',
  stoneMid: '#1e304e',
  stoneDark: '#14223b',
  stoneEdge: 'rgba(195, 220, 255, 0.16)',
});

/** Distinct link palettes (colorblind-paired with unique glyphs + pips). */
export const LINK_STYLES = Object.freeze([
  { color: '#f6c453', glow: 'rgba(246, 196, 83, 0.55)', glyph: 'snowflake', pips: 1 },
  { color: '#7de8ff', glow: 'rgba(125, 232, 255, 0.55)', glyph: 'bell', pips: 2 },
  { color: '#ff8ea1', glow: 'rgba(255, 142, 161, 0.55)', glyph: 'star', pips: 3 },
  { color: '#9cf0a8', glow: 'rgba(156, 240, 168, 0.55)', glyph: 'diamond', pips: 4 },
  { color: '#c8a6ff', glow: 'rgba(200, 166, 255, 0.55)', glyph: 'crescent', pips: 5 },
]);

export const ECHO_TINTS = Object.freeze([
  { core: '#e9fdff', main: '#6ce6ff', deep: '#1e78b4', label: 'I' },
  { core: '#eef5ff', main: '#82c8ff', deep: '#2b58b0', label: 'II' },
  { core: '#ecfff9', main: '#6ff2d6', deep: '#1a7d7b', label: 'III' },
  { core: '#f6efff', main: '#b99cff', deep: '#4e3da3', label: 'IV' },
  { core: '#fff5fb', main: '#fface1', deep: '#8a397c', label: 'V' },
]);

/** Deterministic pseudo-random helper so procedural scenery never flickers. */
export function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function getLinkStyle(linkIndex = 0, explicit = {}) {
  const base = LINK_STYLES[Math.abs(linkIndex) % LINK_STYLES.length];
  return {
    color: explicit.color || base.color,
    glow: explicit.glow || (explicit.color ? hexToRgba(explicit.color, 0.55) : base.glow),
    glyph: explicit.glyph || base.glyph,
    pips: explicit.pips || base.pips,
  };
}

export function getEchoTint(index = 0) {
  const base = ECHO_TINTS[Math.abs(index) % ECHO_TINTS.length];
  if (index < ECHO_TINTS.length) return base;
  return { ...base, label: String(index + 1) };
}

export function hexToRgba(hex, alpha = 1) {
  if (!hex || typeof hex !== 'string') return `rgba(246, 196, 83, ${alpha})`;
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Draw stained-glass / engraved glyph centered at (x, y) with radius `r`.
 */
export function drawGlyph(ctx, type, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  switch (type) {
    case 'snowflake': {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        ctx.moveTo(0, 0);
        ctx.lineTo(cos * r, sin * r);
        const bx = cos * r * 0.58;
        const by = sin * r * 0.58;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a + 0.55) * r * 0.34, by + Math.sin(a + 0.55) * r * 0.34);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a - 0.55) * r * 0.34, by + Math.sin(a - 0.55) * r * 0.34);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }
    case 'bell': {
      ctx.moveTo(0, -r * 0.85);
      ctx.bezierCurveTo(r * 0.55, -r * 0.72, r * 0.62, r * 0.1, r * 0.82, r * 0.45);
      ctx.lineTo(-r * 0.82, r * 0.45);
      ctx.bezierCurveTo(-r * 0.62, r * 0.1, -r * 0.55, -r * 0.72, 0, -r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, r * 0.68, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    case 'star': {
      const spikes = 4;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? r : r * 0.38;
        const a = (Math.PI / spikes) * i - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }
    case 'diamond': {
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.75, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.75, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }
    case 'crescent': {
      ctx.arc(0, 0, r * 0.82, 0.35, Math.PI * 2 - 0.35, false);
      ctx.arc(r * 0.34, 0, r * 0.62, Math.PI * 2 - 0.65, 0.65, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }
    default: {
      ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Draw the static winter sky, moon, distant mountain ridges, village houses,
 * and background pine silhouettes onto an offscreen canvas.
 */
export function drawStaticBackdrop(ctx, width, height, options = {}) {
  const {
    seed = 20261225,
    treeTier = 0,
    isTitle = false,
  } = options;
  const rand = seededRandom(seed);

  // 1. Deep midnight sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.52, PALETTE.skyMid);
  sky.addColorStop(0.84, PALETTE.skyHorizon);
  sky.addColorStop(1, '#1c2f50');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Subtle warm village horizon glow beneath the skyline
  const glowY = height * (isTitle ? 0.72 : 0.65);
  const horizonGlow = ctx.createRadialGradient(
    width * 0.5, glowY, width * 0.04,
    width * 0.5, glowY, width * 0.58
  );
  const warmth = 0.08 + treeTier * 0.045;
  horizonGlow.addColorStop(0, `rgba(255, 204, 118, ${warmth})`);
  horizonGlow.addColorStop(0.5, `rgba(116, 178, 255, ${0.05 + treeTier * 0.015})`);
  horizonGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, width, height);

  // 2. Soft crescent winter moon in upper-right sky
  const moonX = width * 0.81;
  const moonY = height * 0.16;
  const moonR = Math.max(22, Math.min(width, height) * 0.045);
  const moonHalo = ctx.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, moonR * 4.8);
  moonHalo.addColorStop(0, 'rgba(235, 244, 255, 0.22)');
  moonHalo.addColorStop(0.35, 'rgba(130, 185, 255, 0.08)');
  moonHalo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = moonHalo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 4.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.fillStyle = '#f5f2e4';
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.skyTop;
  ctx.globalCompositeOperation = 'source-over';
  const cut = ctx.createLinearGradient(moonX - moonR, moonY - moonR, moonX + moonR, moonY + moonR);
  cut.addColorStop(0, '#071124');
  cut.addColorStop(1, '#0b1831');
  ctx.fillStyle = cut;
  ctx.beginPath();
  ctx.arc(moonX + moonR * 0.36, moonY - moonR * 0.18, moonR * 0.86, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Distant starfield dots (static base; twinkling stars drawn live)
  const starCount = Math.min(180, Math.max(60, Math.floor((width * height) / 9000)));
  for (let i = 0; i < starCount; i++) {
    const sx = rand() * width;
    const sy = rand() * height * 0.58;
    const sr = 0.6 + rand() * 1.4;
    const sa = 0.2 + rand() * 0.55;
    ctx.fillStyle = rand() > 0.82
      ? `rgba(255, 232, 180, ${sa})`
      : `rgba(220, 236, 255, ${sa})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Layered snow-capped mountains
  drawHillLayer(ctx, width, height, height * (isTitle ? 0.60 : 0.44), height * 0.09, '#122444', 'rgba(182, 208, 248, 0.24)', seed + 11);
  drawHillLayer(ctx, width, height, height * (isTitle ? 0.67 : 0.53), height * 0.06, '#0d1d38', 'rgba(205, 224, 255, 0.30)', seed + 29);

  // 5. Distant pine treeline along horizon
  const ridgeY = height * (isTitle ? 0.69 : 0.57);
  const pineStep = Math.max(26, width / 38);
  for (let x = -pineStep; x < width + pineStep; x += pineStep * (0.72 + rand() * 0.55)) {
    const py = ridgeY + (rand() - 0.5) * 24;
    const ph = 34 + rand() * (isTitle ? 54 : 38);
    drawSimplePine(ctx, x, py, ph * 0.55, ph, '#0e2436', 'rgba(208, 228, 255, 0.22)');
  }

  // 6. Snow-covered foreground valley ground
  const groundTop = height * (isTitle ? 0.72 : 0.62);
  const groundGrad = ctx.createLinearGradient(0, groundTop, 0, height);
  groundGrad.addColorStop(0, '#1e3354');
  groundGrad.addColorStop(0.38, '#162745');
  groundGrad.addColorStop(1, '#0d182d');
  ctx.fillStyle = groundGrad;
  ctx.beginPath();
  ctx.moveTo(0, groundTop + 12);
  ctx.bezierCurveTo(width * 0.28, groundTop - 22, width * 0.72, groundTop + 26, width, groundTop - 6);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Soft snowbank crest highlight
  ctx.strokeStyle = 'rgba(220, 236, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, groundTop + 12);
  ctx.bezierCurveTo(width * 0.28, groundTop - 22, width * 0.72, groundTop + 26, width, groundTop - 6);
  ctx.stroke();

  // 7. Distant charming cottages framing the village square
  const chimneys = [];
  const windows = [];
  const houseSlots = isTitle
    ? [
        { fx: 0.11, fy: 0.73, s: 1.05, flip: false },
        { fx: 0.23, fy: 0.75, s: 0.86, flip: true },
        { fx: 0.77, fy: 0.74, s: 0.90, flip: false },
        { fx: 0.89, fy: 0.72, s: 1.08, flip: true },
      ]
    : [
        { fx: 0.08, fy: 0.56, s: 0.78, flip: false },
        { fx: 0.16, fy: 0.62, s: 0.66, flip: true },
        { fx: 0.84, fy: 0.61, s: 0.68, flip: false },
        { fx: 0.92, fy: 0.56, s: 0.82, flip: true },
      ];

  for (const h of houseSlots) {
    const hx = width * h.fx;
    const hy = height * h.fy;
    const scale = h.s * Math.max(0.7, Math.min(1.3, width / 1280));
    const cottageMeta = drawCottage(ctx, hx, hy, scale, h.flip);
    chimneys.push({ x: cottageMeta.x, y: cottageMeta.y });
    if (Array.isArray(cottageMeta.windows)) {
      windows.push(...cottageMeta.windows);
    }
  }

  // 8. Soft snow foreground mounds framing corners
  ctx.fillStyle = 'rgba(205, 224, 250, 0.12)';
  ctx.beginPath();
  ctx.ellipse(width * 0.05, height * 0.98, width * 0.22, height * 0.14, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(width * 0.96, height * 0.98, width * 0.24, height * 0.15, 0.1, 0, Math.PI * 2);
  ctx.fill();

  return { chimneys, windows };
}

function drawHillLayer(ctx, width, height, baseY, amp, fill, rimColor, seed) {
  const rand = seededRandom(seed);
  const pts = [];
  const segs = 10;
  for (let i = 0; i <= segs; i++) {
    pts.push({
      x: (width / segs) * i,
      y: baseY + (rand() - 0.5) * amp * 2,
    });
  }
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  ctx.lineTo(width, pts[pts.length - 1].y);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  ctx.lineTo(width, pts[pts.length - 1].y);
  ctx.stroke();
}

export function drawSimplePine(ctx, cx, baseY, w, h, color, snowColor) {
  ctx.save();
  ctx.fillStyle = color;
  const tiers = 3;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const tw = w * (1 - t * 0.28);
    const ty = baseY - h * (t * 0.34 + 0.14);
    const topY = baseY - h * (0.48 + t * 0.26);
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx + tw * 0.55, ty);
    ctx.lineTo(cx - tw * 0.55, ty);
    ctx.closePath();
    ctx.fill();

    if (snowColor) {
      ctx.fillStyle = snowColor;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx + tw * 0.34, topY + (ty - topY) * 0.42);
      ctx.quadraticCurveTo(cx, topY + (ty - topY) * 0.30, cx - tw * 0.34, topY + (ty - topY) * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = color;
    }
  }
  ctx.restore();
}

/**
 * Draw a cozy snow-roofed timbered cottage with warm golden glowing windows.
 * Returns the chimney smoke origin point `{ x, y }`.
 */
export function drawCottage(ctx, cx, baseY, scale = 1, flip = false) {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(flip ? -scale : scale, scale);

  const w = 104;
  const h = 62;
  const roofH = 44;

  // Warm light spill on the snow in front of the cottage
  const spill = ctx.createRadialGradient(0, 6, 8, 0, 12, 86);
  spill.addColorStop(0, 'rgba(255, 194, 92, 0.26)');
  spill.addColorStop(0.55, 'rgba(255, 168, 68, 0.08)');
  spill.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spill;
  ctx.beginPath();
  ctx.ellipse(0, 8, 86, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Chimney behind roof
  ctx.fillStyle = '#3b2931';
  ctx.fillRect(22, -h - roofH + 8, 15, 36);
  ctx.fillStyle = PALETTE.snowLight;
  drawRoundedRect(ctx, 20, -h - roofH + 5, 19, 6, 3);
  ctx.fill();

  // Cottage body
  const wallGrad = ctx.createLinearGradient(-w / 2, -h, w / 2, 0);
  wallGrad.addColorStop(0, '#2a2234');
  wallGrad.addColorStop(1, '#3f3040');
  ctx.fillStyle = wallGrad;
  drawRoundedRect(ctx, -w / 2, -h, w, h, 3);
  ctx.fill();

  // Timber trim beams
  ctx.fillStyle = 'rgba(20, 15, 28, 0.45)';
  ctx.fillRect(-w / 2, -h, 4, h);
  ctx.fillRect(w / 2 - 4, -h, 4, h);
  ctx.fillRect(-w / 2, -h + 22, w, 3);

  // Gabled roof
  ctx.fillStyle = PALETTE.roofDark;
  ctx.beginPath();
  ctx.moveTo(0, -h - roofH);
  ctx.lineTo(w / 2 + 12, -h + 5);
  ctx.lineTo(-w / 2 - 12, -h + 5);
  ctx.closePath();
  ctx.fill();

  // Thick scalloped snow cap on roof
  ctx.fillStyle = PALETTE.snowLight;
  ctx.beginPath();
  ctx.moveTo(0, -h - roofH - 3);
  ctx.quadraticCurveTo(w * 0.34, -h - roofH * 0.4, w / 2 + 14, -h + 2);
  ctx.quadraticCurveTo(w * 0.42, -h + 12, w * 0.25, -h + 3);
  ctx.quadraticCurveTo(0, -h + 10, -w * 0.25, -h + 3);
  ctx.quadraticCurveTo(-w * 0.42, -h + 12, -w / 2 - 14, -h + 2);
  ctx.quadraticCurveTo(-w * 0.34, -h - roofH * 0.4, 0, -h - roofH - 3);
  ctx.closePath();
  ctx.fill();

  // Soft blue underside shadow on snow overhang
  ctx.fillStyle = PALETTE.snowMid;
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 12, -h + 3);
  ctx.quadraticCurveTo(0, -h + 11, w / 2 + 12, -h + 3);
  ctx.lineTo(w / 2 + 12, -h + 7);
  ctx.quadraticCurveTo(0, -h + 15, -w / 2 - 12, -h + 7);
  ctx.closePath();
  ctx.fill();

  // Warm mullioned windows
  const windows = [
    { x: -30, y: -34, ww: 19, wh: 20 },
    { x: 11, y: -34, ww: 19, wh: 20 },
    { x: -9, y: -h - 14, ww: 18, wh: 14 },
  ];
  for (const win of windows) {
    // Halo
    const wg = ctx.createRadialGradient(
      win.x + win.ww / 2, win.y + win.wh / 2, 2,
      win.x + win.ww / 2, win.y + win.wh / 2, 26
    );
    wg.addColorStop(0, 'rgba(255, 206, 108, 0.52)');
    wg.addColorStop(1, 'rgba(255, 172, 62, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(win.x + win.ww / 2, win.y + win.wh / 2, 26, 0, Math.PI * 2);
    ctx.fill();

    // Pane
    const pg = ctx.createLinearGradient(win.x, win.y, win.x, win.y + win.wh);
    pg.addColorStop(0, PALETTE.windowCore);
    pg.addColorStop(0.6, PALETTE.windowGlow);
    pg.addColorStop(1, PALETTE.windowDeep);
    ctx.fillStyle = pg;
    drawRoundedRect(ctx, win.x, win.y, win.ww, win.wh, 2);
    ctx.fill();

    // Mullion cross
    ctx.fillStyle = '#33222b';
    ctx.fillRect(win.x + win.ww / 2 - 1, win.y, 2, win.wh);
    ctx.fillRect(win.x, win.y + win.wh / 2 - 1, win.ww, 2);

    // Snow windowsill
    ctx.fillStyle = PALETTE.snowLight;
    drawRoundedRect(ctx, win.x - 2, win.y + win.wh - 1, win.ww + 4, 4, 2);
    ctx.fill();
  }

  // Front wooden door with wreath dot
  ctx.fillStyle = '#5c2d32';
  drawRoundedRect(ctx, -8, -22, 16, 22, 3);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brassMid;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, -13, 3.8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();

  const chx = cx + (flip ? -29.5 : 29.5) * scale;
  const chy = baseY + (-h - roofH + 5) * scale;
  const worldWindows = windows.map((win) => ({
    x: cx + (flip ? -(win.x + win.ww / 2) : (win.x + win.ww / 2)) * scale,
    y: baseY + (win.y + win.wh / 2) * scale,
    r: Math.max(win.ww, win.wh) * scale * 2.1,
  }));
  return { x: chx, y: chy, windows: worldWindows };
}

/**
 * Draw animated warm golden halos over cottage windows during celebrations.
 */
export function drawWindowGlowOverlay(ctx, windows, intensity = 0, time = 0, reducedMotion = false) {
  if (!windows?.length || intensity <= 0.01) return;
  ctx.save();
  const clamped = Math.min(1, intensity);
  for (let i = 0; i < windows.length; i++) {
    const w = windows[i];
    const pulse = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 2.6 + i * 1.1);
    const radius = w.r * (0.95 + clamped * 0.45) * pulse;
    const g = ctx.createRadialGradient(w.x, w.y, 2, w.x, w.y, radius);
    g.addColorStop(0, `rgba(255, 240, 180, ${0.42 * clamped * pulse})`);
    g.addColorStop(0.42, `rgba(255, 194, 88, ${0.22 * clamped * pulse})`);
    g.addColorStop(1, 'rgba(255, 168, 52, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(w.x, w.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw animated aurora borealis ribbons drifting gently in the upper sky.
 */
export function drawAurora(ctx, width, height, time, intensity = 1, reducedMotion = false) {
  ctx.save();
  const t = reducedMotion ? 0.4 : time;
  const bands = [
    { y: 0.17, amp: 24, freq: 1.5, speed: 0.16, color1: 'rgba(84, 224, 210, 0)', color2: `rgba(84, 224, 210, ${0.14 * intensity})`, h: 95 },
    { y: 0.25, amp: 18, freq: 2.1, speed: -0.12, color1: 'rgba(116, 178, 255, 0)', color2: `rgba(116, 178, 255, ${0.11 * intensity})`, h: 75 },
    { y: 0.13, amp: 28, freq: 1.2, speed: 0.09, color1: 'rgba(255, 222, 130, 0)', color2: `rgba(255, 222, 130, ${0.07 * intensity})`, h: 65 },
  ];

  for (const b of bands) {
    const baseY = height * b.y;
    const grad = ctx.createLinearGradient(0, baseY - b.h, 0, baseY + b.h * 0.4);
    grad.addColorStop(0, b.color1);
    grad.addColorStop(0.55, b.color2);
    grad.addColorStop(1, b.color1);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, baseY + b.h * 0.5);
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const x = f * width;
      const wave = Math.sin(f * Math.PI * b.freq + t * b.speed) * b.amp
        + Math.cos(f * Math.PI * b.freq * 2.2 - t * b.speed * 0.7) * (b.amp * 0.35);
      ctx.lineTo(x, baseY + wave);
    }
    ctx.lineTo(width, baseY + b.h * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw twinkling stars layered over the static sky.
 */
export function drawTwinklingStars(ctx, stars, time, reducedMotion = false) {
  ctx.save();
  for (const s of stars) {
    const twinkle = reducedMotion
      ? 0.75
      : 0.45 + 0.55 * Math.sin(time * s.speed + s.phase);
    ctx.fillStyle = s.warm
      ? `rgba(255, 232, 178, ${twinkle * s.alpha})`
      : `rgba(222, 240, 255, ${twinkle * s.alpha})`;
    const r = s.r * (0.85 + twinkle * 0.35);
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
    if (s.sparkle && twinkle > 0.72) {
      ctx.strokeStyle = `rgba(255, 244, 214, ${(twinkle - 0.6) * 1.4})`;
      ctx.lineWidth = 1;
      const len = r * 3.8;
      ctx.beginPath();
      ctx.moveTo(s.x - len, s.y);
      ctx.lineTo(s.x + len, s.y);
      ctx.moveTo(s.x, s.y - len);
      ctx.lineTo(s.x, s.y + len);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draw hanging warm fairy-light garlands framing the upper edges of the square.
 */
export function drawGarland(ctx, x1, y1, x2, y2, bulbs, time, treeTier = 0, reducedMotion = false) {
  ctx.save();
  const midX = (x1 + x2) / 2;
  const sag = Math.min(48, Math.hypot(x2 - x1, y2 - y1) * 0.14);
  const ctrlY = (y1 + y2) / 2 + sag;

  // Rope
  ctx.strokeStyle = 'rgba(20, 32, 54, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(midX, ctrlY, x2, y2);
  ctx.stroke();

  // Warm bulbs along curve
  const litBoost = 0.78 + treeTier * 0.08;
  for (let i = 1; i < bulbs; i++) {
    const t = i / bulbs;
    const inv = 1 - t;
    const bx = inv * inv * x1 + 2 * inv * t * midX + t * t * x2;
    const by = inv * inv * y1 + 2 * inv * t * ctrlY + t * t * y2;
    const pulse = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 2.2 + i * 1.3);
    const r = 10 * pulse * litBoost;
    const glow = ctx.createRadialGradient(bx, by, 1, bx, by, r);
    glow.addColorStop(0, 'rgba(255, 240, 185, 0.95)');
    glow.addColorStop(0.35, 'rgba(255, 194, 92, 0.45)');
    glow.addColorStop(1, 'rgba(255, 168, 52, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff5cf';
    ctx.beginPath();
    ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw The Great Everlight — the village's central Christmas tree.
 * `tier` (0..3) progressively lights the bottom, middle, top tiers and star!
 * `victoryGlow` (0..1) boosts radiant bloom for the finale.
 */
export function drawGreatEverlight(ctx, cx, baseY, height, time, tier = 0, victoryGlow = 0, reducedMotion = false, lightsReveal = 1) {
  ctx.save();
  const t = reducedMotion ? 0 : time;
  const w = height * 0.68;
  const clampedTier = Math.max(0, Math.min(3, tier));
  const reveal = Math.max(0, Math.min(1, lightsReveal));

  // Ambient aura behind tree proportional to lit tiers
  const auraStrength = 0.08 + clampedTier * 0.14 + victoryGlow * 0.30;
  const auraR = height * (0.78 + clampedTier * 0.08 + victoryGlow * 0.22);
  const aura = ctx.createRadialGradient(cx, baseY - height * 0.48, height * 0.05, cx, baseY - height * 0.48, auraR);
  aura.addColorStop(0, `rgba(255, 224, 134, ${auraStrength})`);
  aura.addColorStop(0.45, `rgba(116, 220, 255, ${auraStrength * 0.26})`);
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, baseY - height * 0.48, auraR, 0, Math.PI * 2);
  ctx.fill();

  // Snow mound pedestal & trunk
  ctx.fillStyle = 'rgba(205, 226, 252, 0.24)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 4, w * 0.56, height * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3f2a22';
  drawRoundedRect(ctx, cx - w * 0.08, baseY - height * 0.12, w * 0.16, height * 0.15, 3);
  ctx.fill();

  // 3 sculpted evergreen tiers (bottom = tier 1, middle = tier 2, top = tier 3)
  const tiers = [
    { index: 1, bottom: baseY - height * 0.08, top: baseY - height * 0.46, halfW: w * 0.50 },
    { index: 2, bottom: baseY - height * 0.34, top: baseY - height * 0.70, halfW: w * 0.38 },
    { index: 3, bottom: baseY - height * 0.58, top: baseY - height * 0.92, halfW: w * 0.26 },
  ];

  // Track total lights across lit tiers so they can turn on one by one smoothly
  const litTierCounts = tiers.map((seg) => (clampedTier >= seg.index ? 4 + (3 - seg.index) * 2 : 0));
  const totalLitBulbs = Math.max(1, litTierCounts.reduce((a, b) => a + b, 0));
  let litBulbCursor = 0;

  for (const seg of tiers) {
    const isLit = clampedTier >= seg.index;
    const bodyGrad = ctx.createLinearGradient(cx, seg.top, cx, seg.bottom);
    if (isLit) {
      bodyGrad.addColorStop(0, '#2a7568');
      bodyGrad.addColorStop(0.65, '#194f4c');
      bodyGrad.addColorStop(1, '#103437');
    } else {
      bodyGrad.addColorStop(0, '#163740');
      bodyGrad.addColorStop(1, '#0b2029');
    }

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(cx, seg.top);
    ctx.quadraticCurveTo(cx + seg.halfW * 0.55, seg.top + (seg.bottom - seg.top) * 0.55, cx + seg.halfW, seg.bottom);
    ctx.quadraticCurveTo(cx + seg.halfW * 0.45, seg.bottom + height * 0.03, cx, seg.bottom + height * 0.015);
    ctx.quadraticCurveTo(cx - seg.halfW * 0.45, seg.bottom + height * 0.03, cx - seg.halfW, seg.bottom);
    ctx.quadraticCurveTo(cx - seg.halfW * 0.55, seg.top + (seg.bottom - seg.top) * 0.55, cx, seg.top);
    ctx.closePath();
    ctx.fill();

    // Snow frosting highlights on upper bough edges
    ctx.fillStyle = isLit ? 'rgba(232, 245, 255, 0.52)' : 'rgba(182, 212, 242, 0.32)';
    ctx.beginPath();
    ctx.moveTo(cx, seg.top);
    ctx.quadraticCurveTo(cx + seg.halfW * 0.36, seg.top + (seg.bottom - seg.top) * 0.34, cx + seg.halfW * 0.62, seg.top + (seg.bottom - seg.top) * 0.56);
    ctx.quadraticCurveTo(cx, seg.top + (seg.bottom - seg.top) * 0.38, cx - seg.halfW * 0.62, seg.top + (seg.bottom - seg.top) * 0.56);
    ctx.quadraticCurveTo(cx - seg.halfW * 0.36, seg.top + (seg.bottom - seg.top) * 0.34, cx, seg.top);
    ctx.closePath();
    ctx.fill();

    // Garland & twinkling lights per tier
    const gy1 = seg.top + (seg.bottom - seg.top) * 0.62;
    const gy2 = seg.top + (seg.bottom - seg.top) * 0.80;
    const span = seg.halfW * 0.78;

    ctx.strokeStyle = isLit ? 'rgba(248, 210, 108, 0.78)' : 'rgba(120, 152, 186, 0.25)';
    ctx.lineWidth = Math.max(1.2, height * 0.01);
    ctx.beginPath();
    ctx.moveTo(cx - span, gy1);
    ctx.quadraticCurveTo(cx, gy2, cx + span, gy1);
    ctx.stroke();

    // Gently swinging Christmas ornaments when tier is lit
    if (isLit) {
      const ornamentColors = ['#e05362', '#ffd166', '#72e6ff'];
      const ornCount = seg.index === 1 ? 3 : 2;
      for (let oi = 0; oi < ornCount; oi++) {
        const of = ornCount === 1 ? 0.5 : (oi + 0.5) / ornCount;
        const ox = cx - span * 0.72 + of * span * 1.44;
        const oy = seg.top + (seg.bottom - seg.top) * (0.48 + (oi % 2) * 0.14);
        const swing = reducedMotion ? 0 : Math.sin(t * 2.1 + oi * 1.7 + seg.index) * (0.08 + victoryGlow * 0.12);
        const orbR = Math.max(2.6, height * 0.022);
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(swing);
        ctx.strokeStyle = 'rgba(248, 218, 128, 0.75)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, orbR * 1.4);
        ctx.stroke();
        ctx.fillStyle = ornamentColors[(oi + seg.index) % ornamentColors.length];
        ctx.beginPath();
        ctx.arc(0, orbR * 2.1, orbR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath();
        ctx.arc(-orbR * 0.3, orbR * 1.8, orbR * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    const lightCount = 4 + (3 - seg.index) * 2;
    for (let i = 0; i < lightCount; i++) {
      const f = lightCount === 1 ? 0.5 : i / (lightCount - 1);
      const inv = 1 - f;
      const lx = inv * inv * (cx - span) + 2 * inv * f * cx + f * f * (cx + span);
      const ly = inv * inv * gy1 + 2 * inv * f * gy2 + f * f * gy1;
      const bulbThreshold = isLit ? (litBulbCursor / totalLitBulbs) : 2;
      if (isLit) litBulbCursor++;
      const bulbVisible = isLit && (reducedMotion || reveal >= bulbThreshold);

      if (bulbVisible) {
        const pulse = reducedMotion ? 1 : 0.76 + 0.24 * Math.sin(t * 2.8 + i * 1.6 + seg.index * 2);
        const warm = i % 3 === 0 ? '255, 134, 150' : (i % 3 === 1 ? '125, 232, 255' : '255, 224, 130');
        const lr = height * (0.044 + victoryGlow * 0.020) * pulse;
        const lg = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, lr);
        lg.addColorStop(0, `rgba(255, 250, 225, ${0.96})`);
        lg.addColorStop(0.35, `rgba(${warm}, ${0.58 + victoryGlow * 0.25})`);
        lg.addColorStop(1, `rgba(${warm}, 0)`);
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff9df';
        ctx.beginPath();
        ctx.arc(lx, ly, Math.max(1.8, height * 0.012), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(130, 165, 200, 0.28)';
        ctx.beginPath();
        ctx.arc(lx, ly, Math.max(1.4, height * 0.009), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Top Star (Bethlehem 8-point star)
  const starY = baseY - height * 0.96;
  const starLit = clampedTier >= 3 || victoryGlow > 0.2;
  const starPulse = reducedMotion ? 1 : 0.88 + 0.12 * Math.sin(t * 2.8);
  const starR = height * (starLit ? 0.095 : 0.068) * starPulse;

  if (starLit) {
    const sg = ctx.createRadialGradient(cx, starY, 1, cx, starY, starR * (3.6 + victoryGlow * 1.8));
    sg.addColorStop(0, 'rgba(255, 252, 220, 0.95)');
    sg.addColorStop(0.28, 'rgba(255, 214, 108, 0.55)');
    sg.addColorStop(0.65, 'rgba(128, 224, 255, 0.16)');
    sg.addColorStop(1, 'rgba(255, 214, 108, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(cx, starY, starR * (3.6 + victoryGlow * 1.8), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(cx, starY);
  ctx.fillStyle = starLit ? '#fff6c8' : 'rgba(162, 188, 222, 0.55)';
  ctx.strokeStyle = starLit ? PALETTE.brassLight : 'rgba(195, 215, 240, 0.4)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? starR : starR * 0.34;
    const a = (Math.PI / 4) * i - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (starLit) {
    // Diagonal ray glints
    ctx.strokeStyle = 'rgba(255, 244, 194, 0.72)';
    ctx.lineWidth = 1.4;
    const ray = starR * (1.8 + victoryGlow * 0.8);
    ctx.beginPath();
    ctx.moveTo(-ray, 0);
    ctx.lineTo(ray, 0);
    ctx.moveTo(0, -ray);
    ctx.lineTo(0, ray);
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore();
}

/**
 * Draw snow-dusted courtyard floor tile.
 */
export function drawFloorTile(ctx, x, y, size, alt = false, isStart = false) {
  const pad = Math.max(1, size * 0.03);
  const rx = x + pad;
  const ry = y + pad;
  const rs = size - pad * 2;
  const radius = Math.max(4, size * 0.12);

  // Subtle alternating slate-blue cobblestone feel
  const grad = ctx.createLinearGradient(rx, ry, rx, ry + rs);
  if (alt) {
    grad.addColorStop(0, '#2a4166');
    grad.addColorStop(1, '#1d2f4e');
  } else {
    grad.addColorStop(0, '#25395b');
    grad.addColorStop(1, '#182843');
  }
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, rx, ry, rs, rs, radius);
  ctx.fill();

  // Frost rim highlight on top-left
  ctx.strokeStyle = 'rgba(202, 224, 255, 0.14)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, rx + 0.5, ry + 0.5, rs - 1, rs - 1, radius);
  ctx.stroke();

  // Tiny snow corner tufts
  ctx.fillStyle = 'rgba(232, 244, 255, 0.14)';
  ctx.beginPath();
  ctx.arc(rx + rs * 0.14, ry + rs * 0.14, size * 0.06, 0, Math.PI * 2);
  ctx.arc(rx + rs * 0.86, ry + rs * 0.86, size * 0.05, 0, Math.PI * 2);
  ctx.fill();

  if (isStart) {
    // Cozy warm brass compass ring for spawn/start tile
    ctx.save();
    ctx.strokeStyle = 'rgba(246, 196, 83, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size * 0.30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Draw a decorative wall block (snow-topped stone parapet or cozy timber wall).
 */
export function drawWallTile(ctx, x, y, size, variant = 0) {
  const pad = Math.max(0.5, size * 0.02);
  const wx = x + pad;
  const wy = y + pad;
  const ws = size - pad * 2;
  const lift = size * 0.14;
  const radius = Math.max(4, size * 0.11);

  // Drop shadow on floor below
  ctx.fillStyle = 'rgba(5, 10, 24, 0.42)';
  drawRoundedRect(ctx, wx + 1, wy + size * 0.12, ws, ws * 0.94, radius);
  ctx.fill();

  // Front stone face
  const faceGrad = ctx.createLinearGradient(wx, wy + ws * 0.45, wx, wy + ws);
  faceGrad.addColorStop(0, variant % 2 === 0 ? '#2b3957' : '#323f5d');
  faceGrad.addColorStop(1, '#162036');
  ctx.fillStyle = faceGrad;
  drawRoundedRect(ctx, wx, wy - lift * 0.25, ws, ws + lift * 0.25, radius);
  ctx.fill();

  // Subtle brick seam
  ctx.strokeStyle = 'rgba(10, 16, 30, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(wx + 4, wy + ws * 0.68);
  ctx.lineTo(wx + ws - 4, wy + ws * 0.68);
  ctx.stroke();

  // Thick snow-covered top cap
  const capGrad = ctx.createLinearGradient(wx, wy - lift * 0.35, wx, wy + ws * 0.56);
  capGrad.addColorStop(0, '#f4f8ff');
  capGrad.addColorStop(0.65, '#d5e3f6');
  capGrad.addColorStop(1, '#9fb6d8');
  ctx.fillStyle = capGrad;
  drawRoundedRect(ctx, wx, wy - lift * 0.35, ws, ws * 0.72, radius);
  ctx.fill();

  // Warm tiny lantern sconce on occasional walls
  if (variant === 7) {
    const lx = x + size / 2;
    const ly = y + size * 0.72;
    const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, size * 0.42);
    lg.addColorStop(0, 'rgba(255, 224, 140, 0.72)');
    lg.addColorStop(1, 'rgba(255, 180, 72, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, ly, size * 0.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.windowCore;
    ctx.beginPath();
    ctx.arc(lx, ly, size * 0.065, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draw an evergreen tree tile on the board.
 */
export function drawTreeTile(ctx, x, y, size, time, index = 0, reducedMotion = false) {
  const cx = x + size / 2;
  const baseY = y + size * 0.88;
  // Shadow
  ctx.fillStyle = 'rgba(5, 10, 24, 0.38)';
  ctx.beginPath();
  ctx.ellipse(cx, y + size * 0.82, size * 0.36, size * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  drawSimplePine(ctx, cx, baseY, size * 0.74, size * 0.96, '#143c41', 'rgba(232, 245, 255, 0.65)');

  // Tiny warm twinkle ornaments
  const pulse = reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(time * 2.4 + index * 1.9);
  ctx.fillStyle = `rgba(255, 224, 130, ${0.75 * pulse})`;
  ctx.beginPath();
  ctx.arc(cx - size * 0.11, y + size * 0.56, Math.max(1.5, size * 0.036), 0, Math.PI * 2);
  ctx.arc(cx + size * 0.10, y + size * 0.42, Math.max(1.5, size * 0.032), 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Draw a glowing floor light thread linking a pressure plate to its gate.
 */
export function drawLinkThread(ctx, p1, p2, style, active, time, reducedMotion = false) {
  ctx.save();
  const midX = (p1.x + p2.x) / 2;
  const midY = (p1.y + p2.y) / 2;

  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.quadraticCurveTo(midX, midY, p2.x, p2.y);

  if (active) {
    // Outer soft glow
    ctx.strokeStyle = hexToRgba(style.color, 0.28);
    ctx.lineWidth = 7;
    ctx.stroke();

    // Inner bright thread
    ctx.strokeStyle = style.color;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Traveling light bead
    const t = reducedMotion ? 0.5 : (time * 0.65) % 1;
    const inv = 1 - t;
    const bx = inv * inv * p1.x + 2 * inv * t * midX + t * t * p2.x;
    const by = inv * inv * p1.y + 2 * inv * t * midY + t * t * p2.y;
    const bg = ctx.createRadialGradient(bx, by, 0.5, bx, by, 9);
    bg.addColorStop(0, '#fffef0');
    bg.addColorStop(0.5, style.color);
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, 9, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.setLineDash([5, 7]);
    ctx.strokeStyle = hexToRgba(style.color, 0.24);
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draw a glowing brass & stained-glass pressure plate.
 */
export function drawPressurePlate(ctx, cx, cy, size, style, active, pressAmount, time, reducedMotion = false) {
  ctx.save();
  const r = size * 0.34;
  const pressOffset = pressAmount * size * 0.035;
  const pulse = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 3.5);

  if (active) {
    const halo = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 1.9);
    halo.addColorStop(0, hexToRgba(style.color, 0.45 * pulse));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer sunken brass bezel
  ctx.fillStyle = PALETTE.brassDark;
  ctx.beginPath();
  ctx.arc(cx, cy + 1, r * 1.12, 0, Math.PI * 2);
  ctx.fill();

  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rim.addColorStop(0, active ? '#fff0a8' : PALETTE.brassLight);
  rim.addColorStop(0.5, PALETTE.brassMid);
  rim.addColorStop(1, PALETTE.brassDark);
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(cx, cy + pressOffset * 0.3, r * 1.02, 0, Math.PI * 2);
  ctx.fill();

  // Inner stained-glass pad
  const padGrad = ctx.createRadialGradient(cx, cy + pressOffset, 1, cx, cy + pressOffset, r * 0.82);
  if (active) {
    padGrad.addColorStop(0, '#fffdf2');
    padGrad.addColorStop(0.45, style.color);
    padGrad.addColorStop(1, hexToRgba(style.color, 0.72));
  } else {
    padGrad.addColorStop(0, '#2a3f66');
    padGrad.addColorStop(1, '#14223b');
  }
  ctx.fillStyle = padGrad;
  ctx.beginPath();
  ctx.arc(cx, cy + pressOffset, r * 0.82, 0, Math.PI * 2);
  ctx.fill();

  // Matching glyph
  ctx.fillStyle = active ? '#2b1e10' : hexToRgba(style.color, 0.88);
  ctx.strokeStyle = active ? '#2b1e10' : hexToRgba(style.color, 0.88);
  ctx.lineWidth = Math.max(1.5, size * 0.032);
  drawGlyph(ctx, style.glyph, cx, cy + pressOffset, r * 0.44);

  // Matching tiny pips along top rim (colorblind accessibility)
  const pipCount = Math.min(5, style.pips || 1);
  const pipSpacing = size * 0.10;
  const startX = cx - ((pipCount - 1) * pipSpacing) / 2;
  for (let i = 0; i < pipCount; i++) {
    ctx.fillStyle = active ? '#fff8d6' : style.color;
    ctx.beginPath();
    ctx.arc(startX + i * pipSpacing, cy - r * 1.18, Math.max(1.6, size * 0.03), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draw an ornate glowing brass gate with animated open progress (0 = closed, 1 = open).
 * Supports `closingSoon` for Freebuff's Last-Call Flicker warning!
 */
export function drawBrassGate(ctx, x, y, size, style, openProgress, closingSoon, time, reducedMotion = false) {
  ctx.save();
  const cx = x + size / 2;
  const cy = y + size / 2;
  const pad = size * 0.06;
  const innerW = size - pad * 2;
  const innerH = size - pad * 2;

  const flicker = closingSoon && !reducedMotion
    ? 0.5 + 0.5 * Math.sin(time * 18)
    : 0;

  // Floor threshold frame
  ctx.fillStyle = 'rgba(15, 22, 38, 0.65)';
  drawRoundedRect(ctx, x + pad, y + pad, innerW, innerH, size * 0.1);
  ctx.fill();

  // Glow when open or flickering
  if (openProgress > 0.05 || flicker > 0) {
    const glowColor = closingSoon
      ? `rgba(255, 130, 88, ${0.22 + flicker * 0.32})`
      : hexToRgba(style.color, 0.25 * openProgress);
    const gg = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.65);
    gg.addColorStop(0, glowColor);
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated double gate doors parting left & right
  const leafW = (innerW / 2) * (1 - openProgress * 0.88);
  const doorGrad = ctx.createLinearGradient(x, y + pad, x, y + pad + innerH);
  doorGrad.addColorStop(0, PALETTE.brassLight);
  doorGrad.addColorStop(0.5, PALETTE.brassMid);
  doorGrad.addColorStop(1, PALETTE.brassDark);

  const drawLeaf = (lx, lw) => {
    if (lw <= 1) return;
    ctx.fillStyle = doorGrad;
    drawRoundedRect(ctx, lx, y + pad + 2, lw, innerH - 4, 3);
    ctx.fill();
    ctx.fillStyle = '#1b2842';
    const inset = Math.min(4, lw * 0.25);
    if (lw > 8) {
      drawRoundedRect(ctx, lx + inset, y + pad + 8, lw - inset * 2, innerH - 16, 2);
      ctx.fill();
    }
    // Decorative brass bar
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(lx + lw / 2, y + pad + 6);
    ctx.lineTo(lx + lw / 2, y + pad + innerH - 6);
    ctx.stroke();
  };

  drawLeaf(x + pad, leafW);
  drawLeaf(x + size - pad - leafW, leafW);

  // Overhead brass archway border
  ctx.strokeStyle = openProgress > 0.5 ? '#ffe7a0' : PALETTE.brassMid;
  ctx.lineWidth = Math.max(2, size * 0.045);
  drawRoundedRect(ctx, x + pad, y + pad, innerW, innerH, size * 0.1);
  ctx.stroke();

  // Central stained-glass lock badge (fades & lifts as gate opens)
  const lockAlpha = Math.max(0.25, 1 - openProgress * 0.72);
  ctx.save();
  ctx.globalAlpha = lockAlpha;
  const badgeR = size * 0.19;
  const badgeColor = closingSoon
    ? (flicker > 0.5 ? '#ff9d5c' : style.color)
    : (openProgress > 0.5 ? style.color : '#6fb9ff');

  ctx.fillStyle = '#14223a';
  ctx.beginPath();
  ctx.arc(cx, cy, badgeR + 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = openProgress > 0.5 ? style.color : badgeColor;
  ctx.beginPath();
  ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1a1a24';
  ctx.strokeStyle = '#1a1a24';
  ctx.lineWidth = 1.4;
  drawGlyph(ctx, style.glyph, cx, cy, badgeR * 0.62);
  ctx.restore();

  // Corner brass rivets
  const rivets = [
    [x + pad + 4, y + pad + 4],
    [x + size - pad - 4, y + pad + 4],
    [x + pad + 4, y + size - pad - 4],
    [x + size - pad - 4, y + size - pad - 4],
  ];
  ctx.fillStyle = '#fff0b8';
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, Math.max(1.2, size * 0.025), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draw the Star Socket exit pedestal — reacts only to present Nell.
 */
export function drawStarSocket(ctx, cx, cy, size, time, unlocked = true, reducedMotion = false) {
  ctx.save();
  const t = reducedMotion ? 0 : time;
  const r = size * 0.36;
  const pulse = 0.85 + 0.15 * Math.sin(t * 2.6);

  // Soft radiant golden beacon halo
  const halo = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, size * 0.82 * pulse);
  halo.addColorStop(0, unlocked ? 'rgba(255, 236, 164, 0.55)' : 'rgba(130, 195, 255, 0.22)');
  halo.addColorStop(0.5, unlocked ? 'rgba(255, 196, 84, 0.20)' : 'rgba(90, 150, 220, 0.06)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.82 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Rotating dashed brass compass ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(t * 0.45);
  ctx.strokeStyle = unlocked ? 'rgba(255, 222, 130, 0.72)' : 'rgba(145, 185, 225, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Brass pedestal socket
  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rim.addColorStop(0, '#fff2b6');
  rim.addColorStop(0.5, PALETTE.brassMid);
  rim.addColorStop(1, PALETTE.brassDark);
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#13213c';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
  ctx.fill();

  // Central glowing Bethlehem Star
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(t * 1.1) * 0.08);
  const sr = r * 0.62 * pulse;
  ctx.fillStyle = unlocked ? '#fff8d4' : '#8cb6de';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? sr : sr * 0.34;
    const a = (Math.PI / 4) * i - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * Draw Nell (the player) — warm crimson wool cloak, flowing scarf, golden hood,
 * and swinging brass lantern casting a cozy warm light pool on the snow.
 */
export function drawNell(ctx, x, y, size, state = {}) {
  const {
    dir = 'down',
    time = 0,
    hop = 0,
    moving = false,
    reducedMotion = false,
  } = state;

  ctx.save();
  const t = reducedMotion ? 0 : time;
  const facingLeft = dir === 'left';
  const bob = reducedMotion ? 0 : (moving ? Math.abs(Math.sin(t * 12)) * size * 0.03 : Math.sin(t * 3.0) * size * 0.025);
  const lift = hop * size * 0.14;

  // Warm lantern light pool on snow
  const pool = ctx.createRadialGradient(x, y + size * 0.08, 2, x, y + size * 0.08, size * 0.85);
  pool.addColorStop(0, 'rgba(255, 214, 120, 0.34)');
  pool.addColorStop(0.55, 'rgba(255, 176, 72, 0.11)');
  pool.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.arc(x, y + size * 0.08, size * 0.85, 0, Math.PI * 2);
  ctx.fill();

  // Contact shadow
  ctx.fillStyle = 'rgba(6, 12, 26, 0.42)';
  ctx.beginPath();
  ctx.ellipse(x, y + size * 0.28, size * (0.24 - hop * 0.04), size * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(x, y - bob - lift);
  if (facingLeft) ctx.scale(-1, 1);

  const s = size * 0.42;

  // Flowing cream scarf tail
  const flutter = reducedMotion ? 0 : Math.sin(t * 5.2) * s * 0.14;
  ctx.fillStyle = PALETTE.nellScarf;
  ctx.beginPath();
  ctx.moveTo(-s * 0.15, -s * 0.08);
  ctx.quadraticCurveTo(-s * 0.58, -s * 0.04 + flutter, -s * 0.78, s * 0.18 + flutter * 0.6);
  ctx.quadraticCurveTo(-s * 0.52, s * 0.28 + flutter * 0.4, -s * 0.16, s * 0.08);
  ctx.closePath();
  ctx.fill();

  // Cloak / winter coat
  const coat = ctx.createLinearGradient(-s * 0.5, -s * 0.15, s * 0.5, s * 0.68);
  coat.addColorStop(0, '#cf3e50');
  coat.addColorStop(0.6, PALETTE.nellCoat);
  coat.addColorStop(1, PALETTE.nellCoatDark);
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-s * 0.22, -s * 0.08);
  ctx.quadraticCurveTo(0, -s * 0.18, s * 0.22, -s * 0.08);
  ctx.lineTo(s * 0.46, s * 0.60);
  ctx.quadraticCurveTo(0, s * 0.72, -s * 0.46, s * 0.60);
  ctx.closePath();
  ctx.fill();

  // Cream fur trim on cloak hem
  ctx.strokeStyle = PALETTE.nellScarf;
  ctx.lineWidth = Math.max(2, s * 0.13);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, s * 0.58);
  ctx.quadraticCurveTo(0, s * 0.68, s * 0.42, s * 0.58);
  ctx.stroke();

  // Scarf wrap around neck
  ctx.fillStyle = PALETTE.nellScarf;
  drawRoundedRect(ctx, -s * 0.28, -s * 0.12, s * 0.56, s * 0.18, s * 0.08);
  ctx.fill();

  // Face
  ctx.fillStyle = PALETTE.nellSkin;
  ctx.beginPath();
  ctx.arc(0, -s * 0.30, s * 0.28, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheek & gentle eyes
  ctx.fillStyle = 'rgba(225, 110, 110, 0.42)';
  ctx.beginPath();
  ctx.arc(s * 0.14, -s * 0.26, s * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1d24';
  ctx.beginPath();
  ctx.arc(-s * 0.06, -s * 0.32, s * 0.04, 0, Math.PI * 2);
  ctx.arc(s * 0.11, -s * 0.32, s * 0.04, 0, Math.PI * 2);
  ctx.fill();

  // Pointed festive hood with golden pom-pom
  ctx.fillStyle = PALETTE.nellCoat;
  ctx.beginPath();
  ctx.arc(0, -s * 0.36, s * 0.34, Math.PI * 0.92, Math.PI * 2.08);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.94, -s * 0.48, -s * 0.62);
  ctx.quadraticCurveTo(-s * 0.42, -s * 0.42, -s * 0.32, -s * 0.36);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PALETTE.brassLight;
  ctx.lineWidth = Math.max(1.5, s * 0.07);
  ctx.beginPath();
  ctx.arc(0, -s * 0.36, s * 0.33, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();

  ctx.fillStyle = PALETTE.nellScarf;
  ctx.beginPath();
  ctx.arc(-s * 0.50, -s * 0.60, s * 0.11, 0, Math.PI * 2);
  ctx.fill();

  // Swinging brass lantern
  const lx = s * 0.48;
  const ly = s * 0.18 + Math.sin(t * 4.5) * s * 0.03;
  const lg = ctx.createRadialGradient(lx, ly + s * 0.08, 1, lx, ly + s * 0.08, s * 0.55);
  lg.addColorStop(0, 'rgba(255, 245, 198, 0.92)');
  lg.addColorStop(0.35, 'rgba(255, 196, 86, 0.50)');
  lg.addColorStop(1, 'rgba(255, 180, 62, 0)');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(lx, ly + s * 0.08, s * 0.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.brassDark;
  drawRoundedRect(ctx, lx - s * 0.11, ly - s * 0.05, s * 0.22, s * 0.24, 2);
  ctx.fill();
  ctx.fillStyle = '#fff5cf';
  drawRoundedRect(ctx, lx - s * 0.075, ly, s * 0.15, s * 0.14, 1.5);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw a Frost Echo — translucent cyan-blue memory of a past Nell.
 * Includes a subtle playback/resting ring and Roman numeral badge.
 */
export function drawFrostEcho(ctx, x, y, size, state = {}) {
  const {
    dir = 'down',
    time = 0,
    hop = 0,
    echoIndex = 0,
    finished = false,
    reducedMotion = false,
  } = state;

  const tint = getEchoTint(echoIndex);
  const t = reducedMotion ? 0 : time;
  const float = reducedMotion ? 0 : Math.sin(t * 3.4 + echoIndex * 1.4) * size * 0.032;
  const lift = hop * size * 0.12;
  const facingLeft = dir === 'left';

  ctx.save();

  // Frost halo beneath echo
  const halo = ctx.createRadialGradient(x, y + size * 0.08, 2, x, y + size * 0.08, size * 0.72);
  halo.addColorStop(0, hexToRgba(tint.main, finished ? 0.34 : 0.26));
  halo.addColorStop(0.55, hexToRgba(tint.deep, 0.12));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y + size * 0.08, size * 0.72, 0, Math.PI * 2);
  ctx.fill();

  // Ground crystalline ring (solid if holding final pose, rotating dashed if replaying)
  ctx.save();
  ctx.translate(x, y + size * 0.24);
  if (!finished) ctx.rotate(t * 0.8 + echoIndex);
  ctx.strokeStyle = hexToRgba(tint.main, finished ? 0.72 : 0.48);
  ctx.lineWidth = finished ? 1.8 : 1.3;
  if (!finished) ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.28, size * 0.12, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.translate(x, y - float - lift);
  ctx.globalAlpha = finished ? 0.86 : 0.76;
  if (facingLeft) ctx.scale(-1, 1);

  const s = size * 0.40;

  // Ethereal scarf wisp
  const flutter = reducedMotion ? 0 : Math.sin(t * 4.5 + echoIndex) * s * 0.14;
  ctx.fillStyle = hexToRgba(tint.core, 0.65);
  ctx.beginPath();
  ctx.moveTo(-s * 0.14, -s * 0.08);
  ctx.quadraticCurveTo(-s * 0.56, -s * 0.04 + flutter, -s * 0.82, s * 0.18 + flutter);
  ctx.quadraticCurveTo(-s * 0.52, s * 0.26 + flutter * 0.5, -s * 0.16, s * 0.08);
  ctx.closePath();
  ctx.fill();

  // Translucent frost cloak silhouette
  const cloak = ctx.createLinearGradient(0, -s * 0.45, 0, s * 0.66);
  cloak.addColorStop(0, hexToRgba(tint.core, 0.92));
  cloak.addColorStop(0.55, hexToRgba(tint.main, 0.68));
  cloak.addColorStop(1, hexToRgba(tint.deep, 0.18));
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-s * 0.22, -s * 0.08);
  ctx.quadraticCurveTo(0, -s * 0.18, s * 0.22, -s * 0.08);
  ctx.lineTo(s * 0.46, s * 0.56);
  ctx.quadraticCurveTo(s * 0.15, s * 0.70, 0, s * 0.58);
  ctx.quadraticCurveTo(-s * 0.20, s * 0.72, -s * 0.46, s * 0.56);
  ctx.closePath();
  ctx.fill();

  // Glowing inner silhouette edge
  ctx.strokeStyle = hexToRgba(tint.core, 0.75);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Head
  ctx.fillStyle = hexToRgba(tint.core, 0.92);
  ctx.beginPath();
  ctx.arc(0, -s * 0.30, s * 0.27, 0, Math.PI * 2);
  ctx.fill();

  // Soft glowing frost eyes
  ctx.fillStyle = tint.deep;
  ctx.beginPath();
  ctx.arc(-s * 0.06, -s * 0.31, s * 0.036, 0, Math.PI * 2);
  ctx.arc(s * 0.11, -s * 0.31, s * 0.036, 0, Math.PI * 2);
  ctx.fill();

  // Pointed frost hood
  ctx.fillStyle = hexToRgba(tint.main, 0.85);
  ctx.beginPath();
  ctx.arc(0, -s * 0.36, s * 0.34, Math.PI * 0.92, Math.PI * 2.08);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.94, -s * 0.48, -s * 0.62);
  ctx.quadraticCurveTo(-s * 0.42, -s * 0.42, -s * 0.32, -s * 0.36);
  ctx.closePath();
  ctx.fill();

  // Tiny cyan frost lantern
  const lx = s * 0.46;
  const ly = s * 0.16;
  const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, s * 0.42);
  lg.addColorStop(0, '#ffffff');
  lg.addColorStop(0.4, hexToRgba(tint.main, 0.58));
  lg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(lx, ly, s * 0.42, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Crisp Roman numeral badge floating cleanly above hood
  ctx.save();
  const by = y - size * 0.48 - float - lift;
  ctx.fillStyle = 'rgba(10, 22, 42, 0.82)';
  ctx.strokeStyle = hexToRgba(tint.main, 0.88);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, by, Math.max(8, size * 0.145), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = tint.core;
  ctx.font = `600 ${Math.max(9, Math.round(size * 0.16))}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tint.label, x, by + 0.5);
  ctx.restore();
}

/**
 * Draw a brass village lantern latch switch ("K" in OpenCode levels).
 * Once lit by any actor during an attempt, it stays warmly glowing gold.
 */
export function drawLanternSwitch(ctx, cx, cy, size, latched, time, reducedMotion = false) {
  ctx.save();
  const t = reducedMotion ? 0 : time;
  const r = size * 0.30;
  const pulse = 0.88 + 0.12 * Math.sin(t * 3.8);

  if (latched) {
    const halo = ctx.createRadialGradient(cx, cy - size * 0.08, 2, cx, cy - size * 0.08, size * 0.92 * pulse);
    halo.addColorStop(0, 'rgba(255, 240, 174, 0.62)');
    halo.addColorStop(0.45, 'rgba(255, 194, 78, 0.24)');
    halo.addColorStop(1, 'rgba(255, 168, 52, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.08, size * 0.92 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brass octagonal base
  ctx.fillStyle = PALETTE.brassDark;
  ctx.beginPath();
  ctx.arc(cx, cy + size * 0.06, r * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = latched ? '#fff0b2' : PALETTE.brassMid;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Glass lantern housing
  const lw = r * 1.1;
  const lh = r * 1.35;
  const lx = cx - lw / 2;
  const ly = cy - lh * 0.62;
  const pane = ctx.createRadialGradient(cx, ly + lh * 0.5, 1, cx, ly + lh * 0.5, lw * 0.8);
  if (latched) {
    pane.addColorStop(0, '#fffce6');
    pane.addColorStop(0.55, '#ffd166');
    pane.addColorStop(1, '#d98a24');
  } else {
    pane.addColorStop(0, '#4c6790');
    pane.addColorStop(1, '#1d2f4d');
  }
  ctx.fillStyle = pane;
  drawRoundedRect(ctx, lx, ly, lw, lh, 4);
  ctx.fill();
  ctx.strokeStyle = latched ? '#ffe599' : PALETTE.brassMid;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Cap dome
  ctx.fillStyle = PALETTE.brassDark;
  ctx.beginPath();
  ctx.moveTo(lx - 3, ly + 1);
  ctx.quadraticCurveTo(cx, ly - r * 0.65, lx + lw + 3, ly + 1);
  ctx.closePath();
  ctx.fill();

  // Inner flame spark when latched
  if (latched) {
    ctx.fillStyle = '#fffef0';
    ctx.beginPath();
    ctx.arc(cx, ly + lh * 0.52, r * 0.24 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny "K" key glyph below lantern base
  ctx.fillStyle = latched ? '#fff3c4' : 'rgba(205, 224, 248, 0.72)';
  ctx.font = `700 ${Math.max(8, Math.round(size * 0.14))}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('K', cx, cy + size * 0.34);

  ctx.restore();
}

/** Musical note palettes for Echo Choir Christmas bells. */
export const BELL_STYLES = Object.freeze({
  C: { color: '#f8c85a', core: '#fff7d4', deep: '#a36c1c', rim: '#ffe9a6' },
  G: { color: '#7ce8ff', core: '#ebfdff', deep: '#1e6e9c', rim: '#bdf5ff' },
  E: { color: '#ff9eb2', core: '#fff0f3', deep: '#9e3e58', rim: '#ffd1dc' },
});

export function getBellStyle(note = 'C') {
  const key = String(note || 'C').toUpperCase();
  return BELL_STYLES[key] || BELL_STYLES.C;
}

/**
 * Draw a magical Christmas chime bell for The Echo Choir level.
 * Shows an ornate golden/tinted bell, crimson ribbon bow, swinging clapper,
 * glowing halo, optional "next note" pulse ring, and a crisp C / G / E label.
 */
export function drawMusicalBell(ctx, cx, cy, size, state = {}) {
  const {
    note = 'C',
    time = 0,
    swing = 0,
    isLit = false,
    isNext = false,
    reducedMotion = false,
  } = state;

  const upperNote = String(note || 'C').toUpperCase();
  const style = getBellStyle(upperNote);
  const t = reducedMotion ? 0 : time;
  const pulse = reducedMotion ? 1 : 0.86 + 0.14 * Math.sin(t * 4.2);
  const swingAngle = reducedMotion ? 0 : Math.sin(t * 22) * swing * 0.32;

  ctx.save();

  // Floor magical glow halo
  const haloAlpha = isLit ? 0.44 : (isNext ? 0.36 * pulse : 0.20 + swing * 0.4);
  const haloR = size * (isNext ? 0.80 : 0.68);
  const halo = ctx.createRadialGradient(cx, cy + size * 0.02, size * 0.06, cx, cy + size * 0.02, haloR);
  halo.addColorStop(0, hexToRgba(style.color, haloAlpha));
  halo.addColorStop(0.55, hexToRgba(style.color, haloAlpha * 0.35));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy + size * 0.02, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Soft dashed guiding ring under the next bell to play
  if (isNext) {
    ctx.save();
    ctx.translate(cx, cy + size * 0.08);
    ctx.strokeStyle = hexToRgba(style.rim, 0.85 * pulse);
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.41 * pulse, size * 0.30 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Contact shadow
  ctx.fillStyle = 'rgba(5, 10, 24, 0.38)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + size * 0.25, size * 0.24, size * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bell body pivoted from its top crown loop
  const pivotY = cy - size * 0.26;
  ctx.save();
  ctx.translate(cx, pivotY);
  ctx.rotate(swingAngle);

  const bw = size * 0.48;
  const bh = size * 0.44;

  // Brass hanging loop
  ctx.strokeStyle = style.rim;
  ctx.lineWidth = Math.max(1.8, size * 0.036);
  ctx.beginPath();
  ctx.arc(0, -size * 0.03, size * 0.07, 0, Math.PI * 2);
  ctx.stroke();

  // Clapper (peeking out from under bell mouth)
  ctx.fillStyle = isLit || swing > 0.05 ? style.core : PALETTE.brassLight;
  ctx.beginPath();
  ctx.arc(Math.sin(swingAngle * 2) * size * 0.03, bh + size * 0.02, Math.max(3, size * 0.068), 0, Math.PI * 2);
  ctx.fill();

  // Flared Christmas bell silhouette
  const dome = ctx.createLinearGradient(-bw * 0.55, 0, bw * 0.55, bh);
  dome.addColorStop(0, style.core);
  dome.addColorStop(0.28, style.color);
  dome.addColorStop(0.82, style.deep);
  dome.addColorStop(1, '#261a12');
  ctx.fillStyle = dome;
  ctx.beginPath();
  ctx.moveTo(-bw * 0.22, bh * 0.14);
  ctx.quadraticCurveTo(0, -bh * 0.06, bw * 0.22, bh * 0.14);
  ctx.bezierCurveTo(bw * 0.34, bh * 0.42, bw * 0.38, bh * 0.72, bw * 0.56, bh * 0.94);
  ctx.quadraticCurveTo(0, bh * 1.12, -bw * 0.56, bh * 0.94);
  ctx.bezierCurveTo(-bw * 0.38, bh * 0.72, -bw * 0.34, bh * 0.42, -bw * 0.22, bh * 0.14);
  ctx.closePath();
  ctx.fill();

  // Bright rim outline
  ctx.strokeStyle = isLit || isNext ? style.core : style.rim;
  ctx.lineWidth = Math.max(1.2, size * 0.026);
  ctx.stroke();

  // Specular frosty highlight arc on left side of bell
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.lineWidth = Math.max(1.3, size * 0.032);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-bw * 0.14, bh * 0.24);
  ctx.quadraticCurveTo(-bw * 0.22, bh * 0.54, -bw * 0.32, bh * 0.78);
  ctx.stroke();

  // Small festive crimson bow & holly berries at bell crown
  ctx.fillStyle = '#c93448';
  ctx.beginPath();
  ctx.ellipse(-size * 0.09, bh * 0.08, size * 0.085, size * 0.048, -0.35, 0, Math.PI * 2);
  ctx.ellipse(size * 0.09, bh * 0.08, size * 0.085, size * 0.048, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8d77a';
  ctx.beginPath();
  ctx.arc(0, bh * 0.08, Math.max(2.2, size * 0.042), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Crisp note crest badge below bell so players identify C / G / E instantly
  const badgeY = cy + size * 0.30;
  const badgeR = Math.max(9, size * 0.165);
  ctx.fillStyle = isLit ? style.color : 'rgba(9, 19, 38, 0.90)';
  ctx.strokeStyle = isLit || isNext ? style.core : style.color;
  ctx.lineWidth = isNext ? 2 : 1.4;
  ctx.beginPath();
  ctx.arc(cx, badgeY, badgeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isLit ? '#161412' : style.core;
  ctx.font = `800 ${Math.max(10, Math.round(size * 0.19))}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(upperNote, cx, badgeY + 0.5);

  ctx.restore();
}

/**
 * Draw animated Santa Claus in the matching layered paper-cut winter style.
 * Supports poses:
 *   'idle' | 'worried' | 'talking' | 'thinking' | 'pointing' |
 *   'happy' | 'dancing' | 'victoryDance'
 */
export function drawSanta(ctx, x, y, size, state = {}) {
  const {
    pose = 'idle',
    time = 0,
    facing = 'left',
    reducedMotion = false,
  } = state;

  const t = reducedMotion ? 0 : time;
  // Beat phase synced with ~74 BPM soundtrack (STEP_MS = 405ms → ~2.47 beats/sec)
  const beat = t * Math.PI * (1 / 0.405);
  const flipX = facing === 'left' ? -1 : 1;

  // Pose-driven motion values
  let hop = 0;
  let bodyTilt = 0;
  let breath = Math.sin(t * 2.2) * 0.025;
  let leftFootY = 0;
  let rightFootY = 0;
  let leftArmAngle = 0.25;
  let rightArmAngle = -0.25;
  let mouthOpen = 0;
  let browTilt = 0;
  let smile = 1;
  let showSparkleAura = false;

  const blink = !reducedMotion && Math.sin(t * 0.9) > 0.985;

  switch (pose) {
    case 'worried':
      smile = -0.4;
      browTilt = -0.35;
      leftArmAngle = 0.8 + Math.sin(t * 2.6) * 0.08;
      rightArmAngle = -0.8 - Math.sin(t * 2.6) * 0.08;
      bodyTilt = Math.sin(t * 1.6) * 0.025;
      break;
    case 'talking':
      mouthOpen = reducedMotion ? 0.35 : 0.2 + Math.abs(Math.sin(t * 11)) * 0.7;
      leftArmAngle = 0.55 + Math.sin(t * 6.5) * 0.26;
      rightArmAngle = -0.55 + Math.cos(t * 5.8) * 0.24;
      bodyTilt = Math.sin(t * 3.1) * 0.03;
      break;
    case 'thinking':
      smile = 0.35;
      browTilt = 0.18;
      bodyTilt = -0.06;
      leftArmAngle = 0.28;
      rightArmAngle = -2.05 + Math.sin(t * 2.4) * 0.06; // hand touches beard!
      break;
    case 'pointing':
      smile = 0.95;
      bodyTilt = 0.04;
      leftArmAngle = 0.28;
      rightArmAngle = -1.48 + Math.sin(t * 3.8) * 0.08; // points toward puzzle!
      mouthOpen = reducedMotion ? 0 : Math.abs(Math.sin(t * 9)) * 0.35;
      break;
    case 'happy':
      smile = 1.15;
      hop = reducedMotion ? 0 : Math.abs(Math.sin(beat * 1.1)) * size * 0.08;
      leftArmAngle = 1.0 + Math.sin(beat * 2.2) * 0.32;
      rightArmAngle = -1.0 - Math.sin(beat * 2.2) * 0.32;
      bodyTilt = Math.sin(beat * 1.1) * 0.045;
      break;
    case 'dancing':
      smile = 1.15;
      hop = reducedMotion ? 0 : Math.abs(Math.sin(beat)) * size * 0.08;
      bodyTilt = Math.sin(beat) * 0.10;
      leftFootY = reducedMotion ? 0 : Math.max(0, Math.sin(beat)) * -size * 0.075;
      rightFootY = reducedMotion ? 0 : Math.max(0, -Math.sin(beat)) * -size * 0.075;
      leftArmAngle = 1.45 + Math.sin(beat) * 0.85;
      rightArmAngle = -1.45 + Math.sin(beat) * 0.85;
      break;
    case 'victoryDance':
      smile = 1.25;
      showSparkleAura = true;
      hop = reducedMotion ? 0 : Math.abs(Math.sin(beat * 1.15)) * size * 0.13;
      bodyTilt = Math.sin(beat * 1.15) * 0.13;
      leftFootY = reducedMotion ? 0 : Math.max(0, Math.sin(beat * 1.15)) * -size * 0.10;
      rightFootY = reducedMotion ? 0 : Math.max(0, -Math.sin(beat * 1.15)) * -size * 0.10;
      leftArmAngle = 2.0 + Math.sin(beat * 1.15) * 0.65;
      rightArmAngle = -2.0 + Math.sin(beat * 1.15) * 0.65;
      mouthOpen = reducedMotion ? 0.35 : 0.45 + Math.abs(Math.sin(beat * 1.15)) * 0.35;
      break;
    case 'idle':
    default:
      smile = 0.9;
      bodyTilt = Math.sin(t * 1.3) * 0.02;
      break;
  }

  ctx.save();

  // Warm golden aura around Santa (brighter during victory dance)
  const auraR = size * (showSparkleAura ? 0.95 : 0.68);
  const aura = ctx.createRadialGradient(x, y, size * 0.06, x, y, auraR);
  aura.addColorStop(0, showSparkleAura ? 'rgba(255, 226, 134, 0.34)' : 'rgba(255, 212, 118, 0.18)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, y, auraR, 0, Math.PI * 2);
  ctx.fill();

  // Contact shadow
  ctx.fillStyle = 'rgba(6, 12, 26, 0.42)';
  ctx.beginPath();
  ctx.ellipse(x, y + size * 0.36, size * (0.28 - (hop / Math.max(1, size)) * 0.45), size * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  const s = size * 0.42;
  ctx.translate(x, y - hop);
  ctx.scale(flipX, 1);
  ctx.rotate(bodyTilt);
  ctx.scale(1 + breath * 0.4, 1 - breath * 0.4);

  // Little winter boots (moving left/right while dancing!)
  ctx.fillStyle = '#1b1822';
  drawRoundedRect(ctx, -s * 0.36, s * 0.62 + leftFootY * 0.8, s * 0.28, s * 0.22, s * 0.08);
  ctx.fill();
  drawRoundedRect(ctx, s * 0.08, s * 0.62 + rightFootY * 0.8, s * 0.28, s * 0.22, s * 0.08);
  ctx.fill();

  // Helper to draw Santa's crimson coat arms & cozy white mittens
  const drawArm = (ax, ay, angle) => {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.fillStyle = '#c43242';
    drawRoundedRect(ctx, -s * 0.12, 0, s * 0.24, s * 0.46, s * 0.11);
    ctx.fill();
    ctx.fillStyle = '#f8f6f0';
    drawRoundedRect(ctx, -s * 0.13, s * 0.36, s * 0.26, s * 0.11, s * 0.05);
    ctx.fill();
    ctx.fillStyle = '#9f2334';
    ctx.beginPath();
    ctx.arc(0, s * 0.50, s * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Left arm behind belly
  drawArm(-s * 0.42, -s * 0.02, leftArmAngle);

  // Jolly round crimson coat body
  const coatGrad = ctx.createLinearGradient(-s * 0.5, -s * 0.1, s * 0.5, s * 0.7);
  coatGrad.addColorStop(0, '#d83e50');
  coatGrad.addColorStop(0.65, '#b8293b');
  coatGrad.addColorStop(1, '#7a1726');
  ctx.fillStyle = coatGrad;
  ctx.beginPath();
  ctx.moveTo(-s * 0.36, -s * 0.06);
  ctx.quadraticCurveTo(0, -s * 0.18, s * 0.36, -s * 0.06);
  ctx.quadraticCurveTo(s * 0.62, s * 0.36, s * 0.50, s * 0.66);
  ctx.quadraticCurveTo(0, s * 0.76, -s * 0.50, s * 0.66);
  ctx.quadraticCurveTo(-s * 0.62, s * 0.36, -s * 0.36, -s * 0.06);
  ctx.closePath();
  ctx.fill();

  // Fluffy white coat trim along bottom & center
  ctx.fillStyle = '#f7f5ee';
  drawRoundedRect(ctx, -s * 0.50, s * 0.58, s * 1.0, s * 0.14, s * 0.07);
  ctx.fill();
  drawRoundedRect(ctx, -s * 0.08, -s * 0.08, s * 0.16, s * 0.72, s * 0.06);
  ctx.fill();

  // Black leather belt & warm brass buckle
  ctx.fillStyle = '#201926';
  drawRoundedRect(ctx, -s * 0.50, s * 0.28, s * 1.0, s * 0.16, s * 0.04);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brassLight;
  ctx.lineWidth = Math.max(1.8, s * 0.07);
  drawRoundedRect(ctx, -s * 0.14, s * 0.25, s * 0.28, s * 0.22, s * 0.04);
  ctx.stroke();

  // Face
  ctx.fillStyle = '#f6ccb5';
  ctx.beginPath();
  ctx.arc(0, -s * 0.32, s * 0.32, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks & cute button nose
  ctx.fillStyle = 'rgba(232, 114, 118, 0.45)';
  ctx.beginPath();
  ctx.arc(-s * 0.16, -s * 0.26, s * 0.075, 0, Math.PI * 2);
  ctx.arc(s * 0.16, -s * 0.26, s * 0.075, 0, Math.PI * 2);
  ctx.fill();

  // Fluffy white beard
  ctx.fillStyle = '#f7f5ee';
  ctx.beginPath();
  ctx.moveTo(-s * 0.33, -s * 0.24);
  ctx.quadraticCurveTo(-s * 0.38, s * 0.16, 0, s * 0.24);
  ctx.quadraticCurveTo(s * 0.38, s * 0.16, s * 0.33, -s * 0.24);
  ctx.quadraticCurveTo(0, -s * 0.12, -s * 0.33, -s * 0.24);
  ctx.closePath();
  ctx.fill();

  // Mouth (animated when talking / happy / worried!)
  ctx.save();
  if (mouthOpen > 0.12) {
    ctx.fillStyle = '#6f2432';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.12, s * 0.09, s * (0.04 + mouthOpen * 0.06), 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#6f2432';
    ctx.lineWidth = Math.max(1.4, s * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.10, -s * 0.13);
    ctx.quadraticCurveTo(0, -s * 0.13 + smile * s * 0.09, s * 0.10, -s * 0.13);
    ctx.stroke();
  }
  ctx.restore();

  // Warm mustache & rosy nose
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath();
  ctx.ellipse(-s * 0.10, -s * 0.20, s * 0.12, s * 0.055, -0.22, 0, Math.PI * 2);
  ctx.ellipse(s * 0.10, -s * 0.20, s * 0.12, s * 0.055, 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e58886';
  ctx.beginPath();
  ctx.arc(0, -s * 0.25, s * 0.072, 0, Math.PI * 2);
  ctx.fill();

  // Eyes (natural blink!)
  ctx.fillStyle = '#231a24';
  if (blink) {
    ctx.strokeStyle = '#231a24';
    ctx.lineWidth = Math.max(1.4, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(-s * 0.17, -s * 0.36);
    ctx.lineTo(-s * 0.07, -s * 0.36);
    ctx.moveTo(s * 0.07, -s * 0.36);
    ctx.lineTo(s * 0.17, -s * 0.36);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-s * 0.12, -s * 0.36, s * 0.048, 0, Math.PI * 2);
    ctx.arc(s * 0.12, -s * 0.36, s * 0.048, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive white eyebrows
  ctx.strokeStyle = '#f7f5ee';
  ctx.lineWidth = Math.max(1.6, s * 0.055);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.19, -s * 0.44 + browTilt * s * 0.06);
  ctx.lineTo(-s * 0.06, -s * 0.44 - browTilt * s * 0.06);
  ctx.moveTo(s * 0.06, -s * 0.44 - browTilt * s * 0.06);
  ctx.lineTo(s * 0.19, -s * 0.44 + browTilt * s * 0.06);
  ctx.stroke();

  // Classic pointed crimson Santa hat with swinging fluffy pom-pom
  const hatWag = reducedMotion ? 0 : Math.sin(beat * 0.8 + bodyTilt * 4) * s * 0.10;
  ctx.fillStyle = '#c73545';
  ctx.beginPath();
  ctx.moveTo(-s * 0.36, -s * 0.48);
  ctx.quadraticCurveTo(-s * 0.10, -s * 1.06, s * 0.48, -s * 0.68 + hatWag);
  ctx.quadraticCurveTo(s * 0.24, -s * 0.46, s * 0.36, -s * 0.48);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f7f5ee';
  drawRoundedRect(ctx, -s * 0.40, -s * 0.54, s * 0.80, s * 0.14, s * 0.07);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(s * 0.52, -s * 0.66 + hatWag, s * 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Right arm in front for expressive gestures (pointing / thinking / waving!)
  drawArm(s * 0.42, -s * 0.02, rightArmAngle);

  // Tiny floating sparkle glints during victory dance
  if (showSparkleAura && !reducedMotion) {
    for (let i = 0; i < 4; i++) {
      const a = t * 1.8 + (Math.PI / 2) * i;
      const sx = Math.cos(a) * s * 0.92;
      const sy = Math.sin(a) * s * 0.65 - s * 0.1;
      ctx.fillStyle = i % 2 === 0 ? '#fff5c2' : '#ffd86b';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.8, s * 0.055), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
