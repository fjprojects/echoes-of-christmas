/**
 * Echoes of Christmas — Procedural Particle & Visual Effects System
 *
 * Handles snowfall, chimney smoke, snow footprints/trails, echo spawn ripples,
 * rewind time-fold wave, pressure-plate bursts, gate shimmer, tree bloom ribbon,
 * and final victory celebration sparkles.
 */

import { hexToRgba } from './art.js';

export function createEffects() {
  let width = 1280;
  let height = 720;
  let reducedMotion = false;

  let snowflakes = [];
  let smoke = [];
  let particles = [];
  let ripples = [];
  let footprints = [];
  let ribbons = [];
  let chimneys = [];
  let rewindFlash = 0; // 0..1 active reverse-time sweep
  let rewindDuration = 0.36;
  let smokeTimer = 0;
  let celebrationTimer = 0;
  let celebrating = false;

  function initSnow() {
    const count = reducedMotion
      ? 35
      : Math.min(130, Math.max(55, Math.floor((width * height) / 11500)));
    snowflakes = [];
    for (let i = 0; i < count; i++) {
      const layer = Math.random(); // 0 = far, 1 = near
      snowflakes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.9 + layer * 2.5,
        vy: 14 + layer * 34,
        vx: (Math.random() - 0.5) * 14,
        swayAmp: 6 + layer * 16,
        swayFreq: 0.5 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + layer * 0.55,
      });
    }
  }

  function resize(w, h) {
    width = Math.max(1, w);
    height = Math.max(1, h);
    initSnow();
  }

  function setReducedMotion(value) {
    if (reducedMotion === !!value) return;
    reducedMotion = !!value;
    initSnow();
  }

  function setChimneys(list) {
    chimneys = Array.isArray(list) ? list : [];
  }

  function addFootprint(x, y, isEcho = false, color = '#8de8ff', dir = 'down') {
    if (footprints.length > 90) footprints.shift();
    const angle = dir === 'left' ? Math.PI : dir === 'right' ? 0 : dir === 'up' ? -Math.PI / 2 : Math.PI / 2;
    footprints.push({
      x,
      y,
      isEcho,
      color,
      angle,
      life: 1,
      decay: isEcho ? 0.28 : 0.22,
    });
  }

  function spawnStepPuff(x, y, isEcho = false, color = '#7ce8ff') {
    const count = reducedMotion ? 2 : 5;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 12 + Math.random() * 28;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 8,
        r: 1.8 + Math.random() * 2.2,
        color: isEcho ? color : '#eef5ff',
        life: 1,
        decay: 1.9 + Math.random() * 0.8,
        gravity: 16,
      });
    }
  }

  function spawnEchoRipple(x, y, color = '#6ce6ff') {
    ripples.push({ x, y, r: 6, maxR: 72, color, life: 1, decay: 1.35, lineWidth: 3.2 });
    if (!reducedMotion) {
      ripples.push({ x, y, r: 2, maxR: 48, color: '#e9fdff', life: 0.9, decay: 1.7, lineWidth: 2 });
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16 + Math.random() * 0.2;
        const spd = 45 + Math.random() * 65;
        particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 10,
          r: 2 + Math.random() * 2.5,
          color: i % 3 === 0 ? '#ffffff' : color,
          life: 1,
          decay: 1.2 + Math.random() * 0.6,
          gravity: -8,
        });
      }
    }
  }

  function triggerRewind(duration = 0.36) {
    rewindDuration = Math.max(0.18, duration);
    rewindFlash = 1;
    // Also spawn a gentle centered shimmer wave
    ripples.push({
      x: width / 2,
      y: height / 2,
      r: Math.min(width, height) * 0.45,
      maxR: 18,
      color: '#7ce8ff',
      life: 1,
      decay: 1 / rewindDuration,
      lineWidth: 4,
      implode: true,
    });
  }

  function spawnPlateBurst(x, y, active = true, color = '#f6c453') {
    ripples.push({
      x,
      y,
      r: 8,
      maxR: active ? 46 : 30,
      color: active ? color : '#7aa7d6',
      life: 1,
      decay: 2.2,
      lineWidth: active ? 2.8 : 1.6,
    });
    const count = reducedMotion ? 4 : (active ? 12 : 5);
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 25 + Math.random() * 55;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (active ? 18 : 4),
        r: 1.8 + Math.random() * 2.4,
        color: active ? (i % 2 === 0 ? '#fff6cf' : color) : '#98bce0',
        life: 1,
        decay: 1.6 + Math.random() * 0.7,
        gravity: 22,
      });
    }
  }

  function spawnGateBurst(x, y, open = true, color = '#f6c453') {
    const count = reducedMotion ? 4 : 10;
    for (let i = 0; i < count; i++) {
      const vx = (Math.random() - 0.5) * (open ? 90 : 50);
      const vy = (Math.random() - 0.5) * 65 - 12;
      particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 18,
        vx,
        vy,
        r: 1.6 + Math.random() * 2.2,
        color: open ? (i % 2 === 0 ? '#fff5c8' : color) : '#8cc0ea',
        life: 1,
        decay: 1.5 + Math.random() * 0.6,
        gravity: 18,
      });
    }
  }

  function spawnBellRipple(x, y, color = '#f8c85a') {
    ripples.push({
      x,
      y,
      r: 8,
      maxR: 64,
      color,
      life: 1,
      decay: 1.6,
      lineWidth: 3,
    });
    if (!reducedMotion) {
      ripples.push({
        x,
        y,
        r: 4,
        maxR: 42,
        color: '#fff8db',
        life: 0.9,
        decay: 2.1,
        lineWidth: 1.8,
      });
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.25;
        const spd = 28 + Math.random() * 44;
        particles.push({
          x,
          y: y - 4,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 24,
          r: 2 + Math.random() * 2.2,
          color: i % 2 === 0 ? '#fffbe0' : color,
          life: 1,
          decay: 1.2 + Math.random() * 0.5,
          gravity: -14,
        });
      }
    }
  }

  function spawnMelodyResetWave(x, y) {
    ripples.push({
      x,
      y,
      r: 46,
      maxR: 8,
      color: '#8ab4e8',
      life: 0.85,
      decay: 2.0,
      lineWidth: 2.2,
      implode: true,
    });
  }

  function spawnMelodyCompleteBloom(x, y) {
    ripples.push({
      x,
      y,
      r: 10,
      maxR: 86,
      color: '#ffe07d',
      life: 1,
      decay: 1.1,
      lineWidth: 3.5,
    });
    spawnFirework(x, y - 8, '#ffd978');
  }

  /**
   * Launch a luminous golden ribbon curving from origin (exit/player) up to the Great Everlight!
   */
  function spawnTreeRibbon(fromX, fromY, toX, toY, color = '#ffd978') {
    const ctrlX = (fromX + toX) / 2 + (fromX < toX ? -90 : 90);
    const ctrlY = Math.min(fromY, toY) - 90;
    ribbons.push({
      fromX, fromY, toX, toY, ctrlX, ctrlY,
      progress: 0,
      speed: reducedMotion ? 1.8 : 0.72,
      color,
      trail: [],
    });
  }

  function spawnFirework(x, y, color = '#ffd978') {
    const count = reducedMotion ? 10 : 28;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
      const spd = 48 + Math.random() * 115;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 1.8 + Math.random() * 2.6,
        color: i % 4 === 0 ? '#fffef0' : color,
        life: 1,
        decay: 0.7 + Math.random() * 0.45,
        gravity: 48,
      });
    }
    ripples.push({ x, y, r: 8, maxR: 62, color, life: 0.75, decay: 1.4, lineWidth: 2 });
  }

  function setCelebrating(active) {
    celebrating = !!active;
    if (celebrating) {
      celebrationTimer = 0.05;
    }
  }

  function clearGameplayTrails() {
    footprints = [];
    ripples = [];
  }

  function update(dt, time) {
    const clampedDt = Math.min(0.05, Math.max(0, dt));

    // Rewind flash decay
    if (rewindFlash > 0) {
      rewindFlash = Math.max(0, rewindFlash - clampedDt / rewindDuration);
    }

    // Snowfall (briefly drifts upward while rewinding!)
    const windDir = rewindFlash > 0.05 ? -3.4 : 1;
    for (const f of snowflakes) {
      f.y += f.vy * windDir * clampedDt;
      const sway = reducedMotion ? 0 : Math.sin(time * f.swayFreq + f.phase) * f.swayAmp;
      f.x += (f.vx + sway * 0.35) * clampedDt;

      if (f.y > height + 12) {
        f.y = -12;
        f.x = Math.random() * width;
      } else if (f.y < -18) {
        f.y = height + 10;
        f.x = Math.random() * width;
      }
      if (f.x > width + 12) f.x = -10;
      else if (f.x < -12) f.x = width + 10;
    }

    // Chimney smoke puffs
    if (chimneys.length > 0 && !reducedMotion) {
      smokeTimer -= clampedDt;
      if (smokeTimer <= 0) {
        smokeTimer = 0.55;
        const c = chimneys[Math.floor(Math.random() * chimneys.length)];
        smoke.push({
          x: c.x + (Math.random() - 0.5) * 4,
          y: c.y,
          vx: 10 + Math.random() * 8,
          vy: -16 - Math.random() * 8,
          r: 4 + Math.random() * 3,
          life: 1,
          decay: 0.24,
        });
      }
    }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const s = smoke[i];
      s.x += s.vx * clampedDt;
      s.y += s.vy * clampedDt;
      s.r += 6.5 * clampedDt;
      s.life -= s.decay * clampedDt;
      if (s.life <= 0) smoke.splice(i, 1);
    }

    // Footprints fade
    for (let i = footprints.length - 1; i >= 0; i--) {
      footprints[i].life -= footprints[i].decay * clampedDt;
      if (footprints[i].life <= 0) footprints.splice(i, 1);
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;
      p.vy += (p.gravity || 0) * clampedDt;
      p.vx *= 0.98;
      p.life -= p.decay * clampedDt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.life -= r.decay * clampedDt;
      if (r.implode) {
        r.r += (r.maxR - r.r) * Math.min(1, clampedDt * 8);
      } else {
        r.r += (r.maxR - r.r) * Math.min(1, clampedDt * 5.2);
      }
      if (r.life <= 0) ripples.splice(i, 1);
    }

    // Tree celebration ribbons
    for (let i = ribbons.length - 1; i >= 0; i--) {
      const rb = ribbons[i];
      rb.progress += rb.speed * clampedDt;
      const t = Math.min(1, rb.progress);
      const inv = 1 - t;
      const px = inv * inv * rb.fromX + 2 * inv * t * rb.ctrlX + t * t * rb.toX;
      const py = inv * inv * rb.fromY + 2 * inv * t * rb.ctrlY + t * t * rb.toY;
      rb.trail.push({ x: px, y: py, life: 1 });
      if (rb.trail.length > 26) rb.trail.shift();
      for (const tr of rb.trail) tr.life -= 1.4 * clampedDt;

      if (rb.progress >= 1 && !rb.bursted) {
        rb.bursted = true;
        spawnFirework(rb.toX, rb.toY, rb.color);
      }
      if (rb.progress > 1.8) ribbons.splice(i, 1);
    }

    // Ongoing gentle victory golden sparkles
    if (celebrating && !reducedMotion) {
      celebrationTimer -= clampedDt;
      if (celebrationTimer <= 0) {
        celebrationTimer = 1.05 + Math.random() * 0.7;
        const colors = ['#ffd978', '#7ce8ff', '#ff9db0', '#fff5cc'];
        const c = colors[Math.floor(Math.random() * colors.length)];
        spawnFirework(
          width * (0.16 + Math.random() * 0.68),
          height * (0.12 + Math.random() * 0.34),
          c
        );
      }
    }
  }

  function drawBackgroundEffects(ctx) {
    // Soft chimney smoke puffs behind foreground board
    ctx.save();
    for (const s of smoke) {
      ctx.fillStyle = `rgba(218, 232, 250, ${s.life * 0.22})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFootprints(ctx) {
    ctx.save();
    for (const fp of footprints) {
      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(fp.angle);
      if (fp.isEcho) {
        ctx.fillStyle = hexToRgba(fp.color, fp.life * 0.42);
      } else {
        ctx.fillStyle = `rgba(12, 22, 42, ${fp.life * 0.45})`;
      }
      ctx.beginPath();
      ctx.ellipse(0, -3.5, 3.6, 2, 0, 0, Math.PI * 2);
      ctx.ellipse(0, 3.5, 3.6, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawForegroundEffects(ctx) {
    ctx.save();

    // Ripples
    for (const r of ripples) {
      ctx.strokeStyle = hexToRgba(r.color, Math.max(0, r.life * 0.78));
      ctx.lineWidth = r.lineWidth * r.life;
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(1, r.r), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Tree bloom ribbons
    for (const rb of ribbons) {
      for (const tr of rb.trail) {
        if (tr.life <= 0) continue;
        const g = ctx.createRadialGradient(tr.x, tr.y, 0.5, tr.x, tr.y, 12 * tr.life);
        g.addColorStop(0, `rgba(255, 250, 224, ${tr.life * 0.9})`);
        g.addColorStop(0.5, hexToRgba(rb.color, tr.life * 0.55));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, 12 * tr.life, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Sparks & snow puffs
    for (const p of particles) {
      ctx.fillStyle = hexToRgba(p.color, Math.max(0, p.life));
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.6, p.r * p.life), 0, Math.PI * 2);
      ctx.fill();
    }

    // Falling snow overlay
    for (const f of snowflakes) {
      ctx.fillStyle = `rgba(240, 248, 255, ${f.alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle dreamy frost-cyan vignette pulse during rewind
    if (rewindFlash > 0.01 && !reducedMotion) {
      const vg = ctx.createRadialGradient(
        width / 2, height / 2, Math.min(width, height) * 0.25,
        width / 2, height / 2, Math.max(width, height) * 0.72
      );
      vg.addColorStop(0, `rgba(124, 232, 255, ${rewindFlash * 0.08})`);
      vg.addColorStop(1, `rgba(74, 198, 255, ${rewindFlash * 0.34})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  return {
    resize,
    setReducedMotion,
    setChimneys,
    addFootprint,
    spawnStepPuff,
    spawnEchoRipple,
    triggerRewind,
    spawnPlateBurst,
    spawnGateBurst,
    spawnBellRipple,
    spawnMelodyResetWave,
    spawnMelodyCompleteBloom,
    spawnTreeRibbon,
    spawnFirework,
    setCelebrating,
    clearGameplayTrails,
    update,
    drawBackgroundEffects,
    drawFootprints,
    drawForegroundEffects,
  };
}
