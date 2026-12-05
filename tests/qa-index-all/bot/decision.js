// Predictive and adaptive decision engine for Survivol survival bot.

const STRATEGY_PARAMS = {
  evasiva:     { threatW: 1.50, densityW: 42, gemW: 60,  openW: 45, momentum: 16, kiteRange: 0,  orbitW: 18 },
  equilibrada: { threatW: 1.10, densityW: 28, gemW: 145, openW: 30, momentum: 15, kiteRange: 50, orbitW: 22 },
  recoleccion: { threatW: 0.95, densityW: 22, gemW: 210, openW: 24, momentum: 14, kiteRange: 45, orbitW: 20 },
  agresiva:    { threatW: 0.88, densityW: 18, gemW: 130, openW: 22, momentum: 15, kiteRange: 48, orbitW: 24 },
  adaptativa:  { threatW: 1.10, densityW: 28, gemW: 150, openW: 30, momentum: 15, kiteRange: 50, orbitW: 22 }
};

function angleToKeys(ang) {
  // Normalize to [0, 2*PI)
  const a = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  // 8 sectors of 45 deg (PI/4), offset by PI/8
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
    const near80 = state.enemies.filter(e => e.d < 80).length;
    const near140 = state.enemies.filter(e => e.d < 140).length;
    const hasBossNear = state.enemies.some(e => e.boss && e.d < 165);

    if (hpRatio < 0.50 || near80 >= 8 || hasBossNear) {
      return { ...STRATEGY_PARAMS.evasiva, orbitW: 0, mode: hasBossNear ? 'adapt->boss-evade' : 'adapt->evasiva' };
    }
    if (hpRatio > 0.72 && near140 < 14 && !hasBossNear) {
      // Healthy & manageable crowd: collect XP and kite safely
      return { threatW: 1.00, densityW: 24, gemW: 180, openW: 26, momentum: 14, kiteRange: 48, orbitW: 22, mode: 'adapt->recoleccion/kite' };
    }
    return { ...STRATEGY_PARAMS.equilibrada, mode: 'adapt->equilibrada' };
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
        // Pick the clearest ray with fewest close enemies
        let bestI = 0, bestClear = -1e9;
        for (let i = 0; i < 16; i++) {
          const ang = (i * Math.PI * 2) / 16;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          let cScore = (state.rays[i] || 0) * 2;
          for (const e of state.enemies) {
            if (e.d < 90 && (e.dx * ca + e.dy * sa) > 0) cScore -= 25;
          }
          if (Math.cos(ang - this.prevAngle) < -0.5) cScore += 10; // prefer turning away from blocked dir
          if (cScore > bestClear) { bestClear = cScore; bestI = i; }
        }
        this.unstuckAngle = (bestI * Math.PI * 2) / 16;
        this.unstuckUntil = nowMs + 700;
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
      const nearEnemiesCount = state.enemies.filter(e => e.d < 110).length;

      let bestScore = -1e12;
      let bestAng = 0;

      for (let i = 0; i < 16; i++) {
        const ang = (i * Math.PI * 2) / 16;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        let score = 0;

        // 1. Wall / obstacle clearance
        const ray = state.rays[i] !== undefined ? state.rays[i] : 80;
        if (ray === 0) score -= 950;
        else if (ray === 8) score -= 320;
        else if (ray === 16) score -= 110;
        else if (ray === 28) score -= 25;
        score += params.openW * (ray / 80);

        // 2. Predictive player position
        const pxPred = p.x + ca * pSpd * tLook;
        const pyPred = p.y + sa * pSpd * tLook;

        // 3. Enemy threat & density
        for (let j = 0; j < state.enemies.length; j++) {
          const e = state.enemies[j];
          const ed = e.d || 1;
          const eLook = e.boss ? 0.50 : (e.sp > 45 ? 0.45 : tLook);
          const exPred = e.x - (e.dx / ed) * e.sp * eLook;
          const eyPred = e.y - (e.dy / ed) * e.sp * eLook;
          const dPred = Math.hypot(exPred - pxPred, eyPred - pyPred) - e.r - p.r;

          if (e.boss && dPred < 65) {
            score -= params.threatW * (900 / Math.max(2, dPred + 4));
          } else if (dPred < 28) {
            score -= params.threatW * (280 / Math.max(1.5, dPred + 4));
          }
          const dmgW = Math.max(0.6, (e.dmg || 4) / 5) * (e.boss ? 6.5 : 1.0);
          score -= params.threatW * dmgW * (1050 / (dPred * dPred + 140));

          // Cone density penalty
          if (ed < 130) {
            const dot = (e.dx * ca + e.dy * sa) / ed;
            if (dot > 0.64) { // within ~50 deg
              score -= params.densityW * dot * ((130 - ed) / 130);
            }
          }
        }

        // 4. Enemy projectiles (eshots)
        for (let j = 0; j < state.eshots.length; j++) {
          const q = state.eshots[j];
          for (const dt of [0.22, 0.45]) {
            const qx = q.x + q.vx * dt, qy = q.y + q.vy * dt;
            const pxq = p.x + ca * pSpd * dt, pyq = p.y + sa * pSpd * dt;
            const dq = Math.hypot(pxq - qx, pyq - qy);
            if (dq < 16) score -= 420 / Math.max(2, dq);
          }
        }

        // 5. Pickups attraction (heals, chests, pouches, gems)
        const minEd = state.enemies.length ? state.enemies[0].d : 999;
        const gemScale = (hpRatio < 0.35 || minEd < 22) ? 0.35 : 1.0;
        for (let j = 0; j < state.pickups.length; j++) {
          const pk = state.pickups[j];
          const pd = pk.d || 1;
          const dot = ((pk.x - p.x) * ca + (pk.y - p.y) * sa) / pd;
          if (dot <= 0) continue;
          if (pk.type === 'heal' && hpRatio < 0.88) {
            score += (1 - hpRatio) * 360 * dot / (pd + 22);
          } else if (pk.type === 'chest' || pk.type === 'pouch') {
            score += 180 * dot / (pd + 25);
          } else if (pk.type === 'gem' || pk.type === 'coin') {
            const valMul = pk.v >= 20 ? 2.4 : pk.v >= 5 ? 1.7 : 1.0;
            score += params.gemW * gemScale * valMul * dot / (pd + 28);
          }
        }

        // 5b. Tangential circle-kiting around nearest enemy cluster (sweeps back over XP)
        if (params.orbitW && state.enemies.length >= 3 && minEd > 26 && minEd < 130) {
          // Average vector to nearest 5 enemies
          let cx = 0, cy = 0;
          const cnt = Math.min(5, state.enemies.length);
          for (let j = 0; j < cnt; j++) { cx += state.enemies[j].dx; cy += state.enemies[j].dy; }
          const cl = Math.hypot(cx, cy) || 1;
          // Tangent vector (counter-clockwise)
          const tx = -cy / cl, ty = cx / cl;
          const tDot = tx * ca + ty * sa;
          score += params.orbitW * tDot;
        }

        // 6. Kiting sweet-spot for agresiva / adaptativa
        if (params.kiteRange > 0 && state.enemies.length > 0 && hpRatio > 0.62) {
          const nearest = state.enemies[0];
          if (nearest.d > params.kiteRange + 20) {
            const dot = (nearest.dx * ca + nearest.dy * sa) / (nearest.d || 1);
            if (dot > 0) score += 14 * dot;
          }
        }

        // 7. Anti-oscillation momentum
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

    // Skill decision
    let useSkill = false;
    if (state.skill && state.skill.cd <= 0) {
      const sid = state.skill.id;
      const hpRatio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
      const near85 = state.enemies.filter(e => e.d < 85).length;
      const near180 = state.enemies.filter(e => e.d < 180).length;
      const minDist = state.enemies.length ? state.enemies[0].d : 999;
      const bossNear = state.enemies.some(e => e.boss && e.d < 120);

      if (['guardian', 'druida', 'clerica', 'capitan'].includes(sid)) {
        if (hpRatio < 0.72 || near85 >= 4 || (bossNear && hpRatio < 0.85)) useSkill = true;
      } else if (['farolera', 'rastreador', 'caballero', 'preso', 'valentina', 'minero'].includes(sid)) {
        if (near85 >= 3 || minDist < 24 || hpRatio < 0.5 || bossNear) useSkill = true;
      } else {
        if (near180 >= 5 || bossNear || minDist < 32) useSkill = true;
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
