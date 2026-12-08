// Predictive and adaptive decision engine for Survivol survival bot.

const STRATEGY_PARAMS = {
  evasiva:     { threatW: 2.10, densityW: 60, gemW: 35,  openW: 60, momentum: 12, kiteRange: 0,  orbitW: 0  },
  equilibrada: { threatW: 1.25, densityW: 34, gemW: 120, openW: 36, momentum: 14, kiteRange: 50, orbitW: 18 },
  recoleccion: { threatW: 1.05, densityW: 26, gemW: 190, openW: 28, momentum: 13, kiteRange: 45, orbitW: 18 },
  agresiva:    { threatW: 0.95, densityW: 20, gemW: 120, openW: 24, momentum: 14, kiteRange: 48, orbitW: 20 },
  adaptativa:  { threatW: 1.25, densityW: 34, gemW: 130, openW: 36, momentum: 14, kiteRange: 50, orbitW: 18 }
};

function angleToKeys(ang) {
  const a = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const sector = Math.floor((a + Math.PI / 8) / (Math.PI / 4)) % 8;
  switch (sector) {
    case 0: return ['d'];
    case 1: return ['d', 's'];
    case 2: return ['s'];
    case 3: return ['a', 's'];
    case 4: return ['a'];
    case 5: return ['a', 'w'];
    case 6: return ['w'];
    case 7: return ['d', 'w'];
    default: return ['d'];
  }
}

class BotController {
  constructor(strategy = 'adaptativa') {
    this.strategy = STRATEGY_PARAMS[strategy] ? strategy : 'adaptativa';
    this.prevAngle = 0;
    this.posHistory = [];
    this.unstuckUntil = 0;
    this.unstuckAngle = 0;
    this.stuckCount = 0;
    this.dirChanges = 0;
    this.lastSector = -1;
    this.skillsUsed = 0;
  }

  getEffectiveParams(state) {
    const base = STRATEGY_PARAMS[this.strategy];
    if (this.strategy !== 'adaptativa') return { ...base, mode: this.strategy };

    const p = state.player || { hp: 15, maxHp: 15 };
    const hpRatio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
    const near60 = state.enemies.filter(e => e.d < 60).length;
    const near80 = state.enemies.filter(e => e.d < 80).length;
    const near140 = state.enemies.filter(e => e.d < 140).length;
    const hasBossNear = state.enemies.some(e => e.boss && e.d < 180);

    // Panic / surrounded: pure survival
    if (hpRatio < 0.65 || near60 >= 4 || near80 >= 7 || (hasBossNear && (hpRatio < 0.55 || near80 >= 5))) {
      const panic = (hpRatio < 0.35 || near60 >= 8) ? 1.4 : 1.0;
      return {
        threatW: 2.20 * panic,
        densityW: 70 * panic,
        gemW: hpRatio < 0.45 ? 10 : 30,
        openW: 70,
        momentum: 10,
        kiteRange: 0,
        orbitW: 0,
        mode: (hasBossNear && (hpRatio < 0.55 || near80 >= 5)) ? 'adapt->boss-evade' : 'adapt->evasiva'
      };
    }
    // Boss present but manageable: keep distance but keep fighting/kiting in orbit
    if (hasBossNear) {
      return { threatW: 1.45, densityW: 36, gemW: hpRatio > 0.7 ? 90 : 40, openW: 48, momentum: 12, kiteRange: 70, orbitW: 28, mode: 'adapt->boss-kite' };
    }
    // Healthy and space: collect XP but stay safe
    if (hpRatio > 0.75 && near140 < 10 && !hasBossNear) {
      return { threatW: 1.05, densityW: 24, gemW: 190, openW: 30, momentum: 13, kiteRange: 55, orbitW: 24, mode: 'adapt->recoleccion/kite' };
    }
    return { threatW: 1.35, densityW: 38, gemW: 110, openW: 42, momentum: 13, kiteRange: 50, orbitW: 16, mode: 'adapt->equilibrada' };
  }

  decide(state, nowMs = Date.now()) {
    const p = state.player;
    if (!p || state.state !== 'playing') {
      return { keys: [], useSkill: false, reason: 'not-playing' };
    }

    const params = this.getEffectiveParams(state);

    // Track position for stuck detection
    this.posHistory.push({ x: p.x, y: p.y, t: nowMs });
    while (this.posHistory.length > 15 && nowMs - this.posHistory[0].t > 1200) {
      this.posHistory.shift();
    }
    if (this.posHistory.length >= 6 && nowMs - this.posHistory[0].t >= 900 && nowMs > this.unstuckUntil) {
      const oldest = this.posHistory[0];
      const disp = Math.hypot(p.x - oldest.x, p.y - oldest.y);
      if (disp < 6) {
        this.stuckCount++;
        let bestI = 0, bestClear = -1e9;
        for (let i = 0; i < 16; i++) {
          const ang = (i * Math.PI * 2) / 16;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          let cScore = (state.rays[i] || 0) * 3;
          for (const e of state.enemies) {
            if (e.d < 100 && (e.dx * ca + e.dy * sa) > 0) cScore -= 35;
            if (e.d < 45) cScore -= 25;
          }
          if (Math.cos(ang - this.prevAngle) < -0.5) cScore += 15;
          if (cScore > bestClear) { bestClear = cScore; bestI = i; }
        }
        this.unstuckAngle = (bestI * Math.PI * 2) / 16;
        this.unstuckUntil = nowMs + 800;
        this.posHistory = [];
      }
    }

    let chosenAngle = this.prevAngle;
    let reason = params.mode;

    if (nowMs < this.unstuckUntil) {
      chosenAngle = this.unstuckAngle;
      reason = 'unstuck-maneuver';
    } else {
      const hpRatio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
      const pSpd = p.speed || 60;
      const tLook = 0.35;

      // Enemy centroid (for flee bias)
      let cx = 0, cy = 0, cw = 0;
      for (let j = 0; j < state.enemies.length; j++) {
        const e = state.enemies[j];
        if (e.d > 220) continue;
        const w = 1 / Math.max(20, e.d);
        cx += e.dx * w; cy += e.dy * w; cw += w;
      }
      if (cw > 0) { cx /= cw; cy /= cw; }
      const cLen = Math.hypot(cx, cy) || 1;

      let bestScore = -1e12;
      let bestAng = 0;

      for (let i = 0; i < 16; i++) {
        const ang = (i * Math.PI * 2) / 16;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        let score = 0;

        // 1. Wall / obstacle clearance
        const ray = state.rays[i] !== undefined ? state.rays[i] : 80;
        if (ray === 0) score -= 1200;
        else if (ray === 8) score -= 450;
        else if (ray === 16) score -= 160;
        else if (ray === 28) score -= 40;
        score += params.openW * (ray / 80);

        // 2. Predictive player position
        const pxPred = p.x + ca * pSpd * tLook;
        const pyPred = p.y + sa * pSpd * tLook;

        // 3. Enemy threat & density
        let nearestD = 999;
        for (let j = 0; j < state.enemies.length; j++) {
          const e = state.enemies[j];
          const ed = e.d || 1;
          const eLook = e.boss ? 0.50 : (e.sp > 45 ? 0.45 : tLook);
          const exPred = e.x - (e.dx / ed) * e.sp * eLook;
          const eyPred = e.y - (e.dy / ed) * e.sp * eLook;
          const dPred = Math.hypot(exPred - pxPred, eyPred - pyPred) - e.r - p.r;
          if (dPred < nearestD) nearestD = dPred;

          if (e.boss && dPred < 80) {
            score -= params.threatW * (1200 / Math.max(2, dPred + 4));
          } else if (dPred < 32) {
            score -= params.threatW * (420 / Math.max(1.5, dPred + 3));
          }
          const dmgW = Math.max(0.6, (e.dmg || 4) / 5) * (e.boss ? 6.5 : 1.0);
          score -= params.threatW * dmgW * (1200 / (dPred * dPred + 120));

          // Cone density penalty
          if (ed < 140) {
            const dot = (e.dx * ca + e.dy * sa) / ed;
            if (dot > 0.60) {
              score -= params.densityW * dot * ((140 - ed) / 140);
            }
          }
        }

        // Bonus for keeping nearest enemy farther away
        if (nearestD < 999) score += Math.min(nearestD, 120) * 1.2;

        // Flee centroid when surrounded
        if (state.enemies.length > 0) {
          const awayDot = -((cx / cLen) * ca + (cy / cLen) * sa);
          const crowd = Math.min(1, state.enemies.filter(e => e.d < 120).length / 12);
          score += awayDot * (18 + 55 * crowd) * (hpRatio < 0.6 ? 1.6 : 1.0);
        }

        // 4. Enemy projectiles (eshots)
        for (let j = 0; j < state.eshots.length; j++) {
          const q = state.eshots[j];
          for (const dt of [0.22, 0.45]) {
            const qx = q.x + q.vx * dt, qy = q.y + q.vy * dt;
            const pxq = p.x + ca * pSpd * dt, pyq = p.y + sa * pSpd * dt;
            const dq = Math.hypot(pxq - qx, pyq - qy);
            if (dq < 18) score -= 520 / Math.max(2, dq);
          }
        }

        // 5. Pickups attraction
        const minEd = state.enemies.length ? state.enemies[0].d : 999;
        const gemScale = (hpRatio < 0.40 || minEd < 28) ? 0.15 : (hpRatio < 0.7 ? 0.55 : 1.0);
        for (let j = 0; j < state.pickups.length; j++) {
          const pk = state.pickups[j];
          const pd = pk.d || 1;
          const dot = ((pk.x - p.x) * ca + (pk.y - p.y) * sa) / pd;
          if (dot <= 0) continue;
          if (pk.type === 'heal' && hpRatio < 0.95) {
            score += (1 - hpRatio + 0.2) * 520 * dot / (pd + 18);
          } else if (pk.type === 'chest' || pk.type === 'pouch') {
            score += 220 * dot / (pd + 25);
          } else if (pk.type === 'gem' || pk.type === 'coin') {
            const valMul = pk.v >= 20 ? 2.4 : pk.v >= 5 ? 1.7 : 1.0;
            score += params.gemW * gemScale * valMul * dot / (pd + 28);
          }
        }

        // 5b. Tangential circle-kiting (only when not panicking)
        if (params.orbitW && state.enemies.length >= 3 && minEd > 30 && minEd < 130 && hpRatio > 0.6) {
          let ocx = 0, ocy = 0;
          const cnt = Math.min(5, state.enemies.length);
          for (let j = 0; j < cnt; j++) { ocx += state.enemies[j].dx; ocy += state.enemies[j].dy; }
          const cl = Math.hypot(ocx, ocy) || 1;
          const tx = -ocy / cl, ty = ocx / cl;
          const tDot = tx * ca + ty * sa;
          score += params.orbitW * tDot;
        }

        // 6. Kiting sweet-spot
        if (params.kiteRange > 0 && state.enemies.length > 0 && hpRatio > 0.70) {
          const nearest = state.enemies[0];
          if (nearest.d > params.kiteRange + 20) {
            const dot = (nearest.dx * ca + nearest.dy * sa) / (nearest.d || 1);
            if (dot > 0) score += 16 * dot;
          }
        }

        // 7. Momentum
        score += params.momentum * Math.cos(ang - this.prevAngle);

        if (score > bestScore) {
          bestScore = score;
          bestAng = ang;
        }
      }

      chosenAngle = bestAng;
    }

    this.prevAngle = chosenAngle;
    const keys = angleToKeys(chosenAngle);
    const sector = Math.floor((((chosenAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) + Math.PI / 8) / (Math.PI / 4)) % 8;
    if (this.lastSector !== -1 && this.lastSector !== sector) this.dirChanges++;
    this.lastSector = sector;

    // Skill decision (more aggressive use for survival)
    let useSkill = false;
    if (state.skill && state.skill.cd <= 0) {
      const sid = state.skill.id;
      const hpRatio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
      const near60 = state.enemies.filter(e => e.d < 60).length;
      const near85 = state.enemies.filter(e => e.d < 85).length;
      const near180 = state.enemies.filter(e => e.d < 180).length;
      const minDist = state.enemies.length ? state.enemies[0].d : 999;
      const bossNear = state.enemies.some(e => e.boss && e.d < 140);

      if (['guardian', 'druida', 'clerica', 'capitan'].includes(sid)) {
        // defensive/support skills: use when in danger or low hp
        if (hpRatio < 0.80 || near85 >= 3 || near60 >= 2 || bossNear) useSkill = true;
      } else if (['farolera', 'rastreador', 'caballero', 'preso', 'valentina', 'minero'].includes(sid)) {
        // offensive/escape skills: use to break pressure
        if (near85 >= 2 || minDist < 30 || hpRatio < 0.60 || bossNear) useSkill = true;
      } else {
        if (near180 >= 4 || bossNear || minDist < 40 || near85 >= 2) useSkill = true;
      }
    }
    if (useSkill) this.skillsUsed++;

    return {
      keys,
      useSkill,
      angleDeg: Math.round((chosenAngle * 180) / Math.PI),
      reason
    };
  }
}

module.exports = { BotController, STRATEGY_PARAMS, angleToKeys };

