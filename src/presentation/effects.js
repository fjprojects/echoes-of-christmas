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
  let floatingStars = [];
  let musicNotes = [];
  let confetti = [];
  let chimneys = [];
  let rewindFlash = 0; // 0..1 active reverse-time sweep
  let rewindDuration = 0.36;
  let goldenSnowTimer = 0;
  let goldenSnowDuration = 4.5;
  let screenGlow = 0;
  let targetScreenGlow = 0;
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
   * Gentle rising golden 4-point stars drifting upward into the night sky.
   */
  function spawnRisingStars(count = 14, centerX = width * 0.5, baseY = height * 0.72, spreadX = width * 0.72) {
    const safeCount = reducedMotion ? Math.min(5, count) : count;
    for (let i = 0; i < safeCount; i++) {
      floatingStars.push({
        x: centerX + (Math.random() - 0.5) * spreadX,
        y: baseY + (Math.random() - 0.5) * height * 0.22,
        vy: -22 - Math.random() * 34,
        vx: (Math.random() - 0.5) * 12,
        swayAmp: 8 + Math.random() * 14,
        swayPhase: Math.random() * Math.PI * 2,
        r: 4 + Math.random() * 5.5,
        color: i % 3 === 0 ? '#fff9d6' : '#ffd86b',
        life: 1,
        decay: 0.24 + Math.random() * 0.14,
        delay: i * 0.08,
      });
    }
  }

  /**
   * Golden music notes ("♪") curving smoothly from bells toward the Great Everlight.
   */
  function spawnMusicNotes(fromX, fromY, toX, toY, count = 4, color = '#ffd978') {
    const safeCount = reducedMotion ? Math.min(2, count) : count;
    for (let i = 0; i < safeCount; i++) {
      musicNotes.push({
        fromX: fromX + (Math.random() - 0.5) * 18,
        fromY: fromY + (Math.random() - 0.5) * 10,
        toX: toX + (Math.random() - 0.5) * 34,
        toY: toY + (Math.random() - 0.5) * 44,
        ctrlX: (fromX + toX) / 2 + (Math.random() - 0.5) * 110,
        ctrlY: Math.min(fromY, toY) - 45 - Math.random() * 65,
        progress: 0,
        delay: i * 0.20,
        speed: reducedMotion ? 1.2 : 0.44 + Math.random() * 0.14,
        color,
        size: 16 + Math.random() * 6,
      });
    }
  }

  /**
   * Trigger a cohesive celebration for normal levels, Echo Choir, or Victory.
   */
  function triggerGoldenSnow(duration = 4.5) {
    goldenSnowDuration = Math.max(2, duration);
    goldenSnowTimer = goldenSnowDuration;
  }

  function setWarmScreenGlow(value) {
    targetScreenGlow = Math.max(0, Math.min(1, value));
  }

  /**
   * Festive Christmas confetti flakes (gold, crimson, frost cyan, evergreen, snow).
   */
  function spawnConfettiBurst(x = width * 0.5, y = height * 0.28, count = 28) {
    if (reducedMotion) return;
    const colors = ['#ffd86b', '#d9485f', '#72e6ff', '#45b887', '#fff7e0'];
    const safeCount = Math.min(48, count);
    for (let i = 0; i < safeCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 145;
      confetti.push({
        x: x + (Math.random() - 0.5) * 40,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd * 0.65 - 65,
        w: 4 + Math.random() * 4.5,
        h: 2.5 + Math.random() * 3,
        rot: Math.random() * Math.PI * 2,
        rotSpd: (Math.random() - 0.5) * 8,
        color: colors[i % colors.length],
        life: 1,
        decay: 0.24 + Math.random() * 0.14,
      });
    }
    if (confetti.length > 140) confetti.splice(0, confetti.length - 140);
  }

  function resetCelebrations() {
    celebrating = false;
    goldenSnowTimer = 0;
    targetScreenGlow = 0;
    musicNotes = [];
    floatingStars = [];
    confetti = [];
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

    // Golden snowfall & warm ambient screen glow decay
    if (goldenSnowTimer > 0) {
      goldenSnowTimer = Math.max(0, goldenSnowTimer - clampedDt);
    }
    screenGlow += (targetScreenGlow - screenGlow) * Math.min(1, clampedDt * 2.2);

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
        celebrationTimer = 1.2 + Math.random() * 0.7;
        const colors = ['#ffd978', '#7ce8ff', '#ff9db0', '#fff5cc'];
        const c = colors[Math.floor(Math.random() * colors.length)];
        spawnFirework(
          width * (0.16 + Math.random() * 0.68),
          height * (0.12 + Math.random() * 0.34),
          c
        );
        if (floatingStars.length < 28) {
          spawnRisingStars(3, width * 0.5, height * 0.76, width * 0.68);
        }
        if (confetti.length < 60) {
          spawnConfettiBurst(width * (0.2 + Math.random() * 0.6), height * 0.16, 12);
        }
      }
    }

    // Festive fluttering confetti
    for (let i = confetti.length - 1; i >= 0; i--) {
      const cf = confetti[i];
      cf.x += cf.vx * clampedDt + Math.sin(time * 3.5 + cf.rot) * 16 * clampedDt;
      cf.y += cf.vy * clampedDt;
      cf.vy += 115 * clampedDt;
      cf.vx *= 0.985;
      cf.rot += cf.rotSpd * clampedDt;
      cf.life -= cf.decay * clampedDt;
      if (cf.life <= 0 || cf.y > height + 20) confetti.splice(i, 1);
    }

    // Floating rising golden stars
    for (let i = floatingStars.length - 1; i >= 0; i--) {
      const st = floatingStars[i];
      if (st.delay > 0) {
        st.delay -= clampedDt;
        continue;
      }
      st.y += st.vy * clampedDt;
      const sway = reducedMotion ? 0 : Math.sin(time * 1.8 + st.swayPhase) * st.swayAmp;
      st.x += (st.vx + sway * 0.28) * clampedDt;
      st.life -= st.decay * clampedDt;
      if (st.life <= 0) floatingStars.splice(i, 1);
    }

    // Curved floating golden music notes
    for (let i = musicNotes.length - 1; i >= 0; i--) {
      const mn = musicNotes[i];
      if (mn.delay > 0) {
        mn.delay -= clampedDt;
        continue;
      }
      mn.progress += mn.speed * clampedDt;
      if (mn.progress >= 1) {
        spawnPlateBurst(mn.toX, mn.toY, true, mn.color);
        musicNotes.splice(i, 1);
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

    // Festive Christmas confetti
    for (const cf of confetti) {
      ctx.save();
      ctx.translate(cf.x, cf.y);
      ctx.rotate(cf.rot);
      ctx.fillStyle = hexToRgba(cf.color, Math.max(0, Math.min(1, cf.life)));
      ctx.fillRect(-cf.w / 2, -cf.h / 2, cf.w, cf.h);
      ctx.restore();
    }

    // Floating golden stars drifting upward
    for (const st of floatingStars) {
      if (st.delay > 0) continue;
      const a = Math.max(0, Math.min(1, st.life));
      const g = ctx.createRadialGradient(st.x, st.y, 0.5, st.x, st.y, st.r * 2.4);
      g.addColorStop(0, `rgba(255, 250, 215, ${a * 0.78})`);
      g.addColorStop(0.5, hexToRgba(st.color, a * 0.35));
      g.addColorStop(1, 'rgba(255, 214, 108, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.fillStyle = hexToRgba(st.color, a);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? st.r : st.r * 0.35;
        const ang = (Math.PI / 4) * i - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Floating golden music notes curving toward the Great Everlight
    for (const mn of musicNotes) {
      if (mn.delay > 0) continue;
      const t = Math.min(1, mn.progress);
      const inv = 1 - t;
      const nx = inv * inv * mn.fromX + 2 * inv * t * mn.ctrlX + t * t * mn.toX;
      const ny = inv * inv * mn.fromY + 2 * inv * t * mn.ctrlY + t * t * mn.toY;
      const fade = t < 0.15 ? t / 0.15 : (t > 0.85 ? (1 - t) / 0.15 : 1);

      const ng = ctx.createRadialGradient(nx, ny, 1, nx, ny, mn.size * 1.15);
      ng.addColorStop(0, `rgba(255, 248, 210, ${fade * 0.65})`);
      ng.addColorStop(1, 'rgba(255, 210, 96, 0)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx, ny, mn.size * 1.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = hexToRgba(mn.color, fade);
      ctx.font = `700 ${Math.round(mn.size)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♪', nx, ny);
    }

    // Falling snow overlay (gently turns into warm golden sparkles during celebrations)
    const goldMix = goldenSnowTimer > 0
      ? Math.min(1, goldenSnowTimer / Math.min(1.5, goldenSnowDuration))
      : 0;
    for (let i = 0; i < snowflakes.length; i++) {
      const f = snowflakes[i];
      const useGold = goldMix > 0 && (i % 3 !== 0 || goldMix > 0.65);
      if (useGold) {
        const twinkle = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(f.phase + goldenSnowTimer * 4);
        ctx.fillStyle = `rgba(255, 224, 128, ${f.alpha * twinkle * (0.45 + goldMix * 0.55)})`;
      } else {
        ctx.fillStyle = `rgba(240, 248, 255, ${f.alpha})`;
      }
      ctx.beginPath();
      ctx.arc(f.x, f.y, useGold ? f.r * (1.05 + goldMix * 0.25) : f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft warm golden celebration screen glow
    if (screenGlow > 0.01) {
      const sg = ctx.createRadialGradient(
        width * 0.5, height * 0.45, Math.min(width, height) * 0.12,
        width * 0.5, height * 0.5, Math.max(width, height) * 0.72
      );
      sg.addColorStop(0, `rgba(255, 224, 134, ${screenGlow * (reducedMotion ? 0.10 : 0.18)})`);
      sg.addColorStop(0.6, `rgba(255, 194, 88, ${screenGlow * (reducedMotion ? 0.05 : 0.10)})`);
      sg.addColorStop(1, 'rgba(255, 178, 64, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, width, height);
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
    spawnRisingStars,
    spawnMusicNotes,
    spawnConfettiBurst,
    triggerGoldenSnow,
    setWarmScreenGlow,
    resetCelebrations,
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
