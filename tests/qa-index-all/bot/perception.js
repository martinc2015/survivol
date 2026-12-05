// Read-only perception module for Survivol survival bot.
// Uses window.__deep.run purely for read-only observation (no state mutation).

const PERCEIVE_FN = `(function(){
  const p = player;
  const mp = curMap();
  const st = state;
  const out = {
    state: st,
    elapsed: elapsed,
    level: level,
    xp: xp,
    xpNeed: xpNeed,
    kills: kills,
    coins: coins,
    map: { id: selectedMap, lane: !!mp.lane, maze: !!mp.maze, bossT: mp.bossT || 600 },
    diff: selectedDiff,
    char: selectedChar,
    fps: { cur: fpsCur, avg: fpsAvg, drops: fpsDrops },
    counts: {
      enemies: enemies.length,
      bullets: bullets.length,
      eshots: typeof eshots !== 'undefined' ? eshots.length : 0,
      particles: particles.length,
      pickups: pickups.length,
      brks: brks.length
    },
    skill: {
      id: typeof curSkill === 'function' ? (Object.keys(SKILLS).find(k => SKILLS[k] === curSkill()) || selectedChar) : selectedChar,
      cd: typeof skillCd === 'number' ? skillCd : 0,
      max: typeof skillMax === 'number' ? skillMax : 14
    },
    shieldLeft: typeof shieldLeft === 'number' ? shieldLeft : 0,
    reviveLeft: typeof reviveLeft === 'number' ? reviveLeft : 0,
    player: p ? {
      x: p.x, y: p.y, r: p.r, hp: p.hp, maxHp: p.maxHp, inv: p.inv,
      face: p.face, moving: !!p.moving, dead: !!p.dead,
      ax: p.ax, ay: p.ay,
      speed: 60 * (stats ? stats.speed : 1) * (p.charSpeedMul || 1) * (buffs && buffs.spd > 0 ? 1.08 : 1) * (typeof WX !== 'undefined' ? WX.pSpd : 1)
    } : null,
    gear: {
      w: gear ? gear.w.map(w => ({ id: w.id, lv: w.lv, evo: !!w.evo, need: WDEF[w.id] && WDEF[w.id].evo ? WDEF[w.id].evo.need : null })) : [],
      p: gear ? gear.p.map(x => ({ id: x.id, lv: x.lv, max: PDEF[x.id] ? PDEF[x.id].max : 5 })) : []
    },
    enemies: [],
    eshots: [],
    pickups: [],
    rays: [],
    choice: null,
    finalBoss: finalBoss && !finalBoss.dead ? { x: finalBoss.x, y: finalBoss.y, hp: finalBoss.hp, maxHp: finalBoss.maxHp, r: finalBoss.r } : null
  };

  if (st === 'levelup' && choice && choice.opts) {
    out.choice = {
      chest: !!choice.chest,
      relic: !!choice.relic,
      shop: !!choice.shop,
      rerollDisabled: !!($('rerollBtn') && $('rerollBtn').disabled),
      opts: choice.opts.map((o, i) => {
        const ci = typeof cardInfo === 'function' ? cardInfo(o) : {};
        return {
          idx: i,
          type: o.type,
          id: o.id || null,
          name: ci.name || o.id || o.type,
          lv: ci.lv || 0,
          max: ci.max || 0,
          evoNeed: (o.id && WDEF[o.id] && WDEF[o.id].evo) ? WDEF[o.id].evo.need : null
        };
      })
    };
  }

  if (!p) return out;

  const px = p.x, py = p.y;

  // Sample nearby enemies (up to 90 closest within 260px)
  const nearE = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.dead) continue;
    const dx = e.x - px, dy = e.y - py;
    const d2 = dx * dx + dy * dy;
    if (d2 <= 260 * 260 || e.boss) {
      nearE.push({ x: e.x, y: e.y, dx, dy, d: Math.sqrt(d2), r: e.r, sp: e.sp || 0, dmg: e.dmg || 1, boss: !!e.boss, kind: e.kind });
    }
  }
  nearE.sort((a, b) => a.d - b.d);
  out.enemies = nearE.slice(0, 90);

  // Sample enemy projectiles
  if (typeof eshots !== 'undefined') {
    for (let i = 0; i < eshots.length; i++) {
      const q = eshots[i];
      const dx = q.x - px, dy = q.y - py;
      if (dx * dx + dy * dy <= 220 * 220) {
        out.eshots.push({ x: q.x, y: q.y, vx: q.vx, vy: q.vy, life: q.life, dmg: q.dmg });
      }
    }
  }

  // Sample pickups (heals, chests, pouches always prioritized, plus nearest gems/coins)
  const gems = [];
  for (let i = 0; i < pickups.length; i++) {
    const pk = pickups[i];
    if (pk.dead) continue;
    const dx = pk.x - px, dy = pk.y - py;
    const d2 = dx * dx + dy * dy;
    if (pk.type === 'heal' || pk.type === 'chest' || pk.type === 'pouch') {
      if (d2 <= 400 * 400) out.pickups.push({ type: pk.type, x: pk.x, y: pk.y, d: Math.sqrt(d2), v: pk.v || 1 });
    } else if (pk.type === 'gem' || pk.type === 'coin') {
      if (d2 <= 220 * 220) gems.push({ type: pk.type, x: pk.x, y: pk.y, d: Math.sqrt(d2), v: pk.v || 1 });
    }
  }
  gems.sort((a, b) => a.d - b.d);
  for (let i = 0; i < Math.min(40, gems.length); i++) out.pickups.push(gems[i]);

  // 16-direction obstacle raycast using solidAt + lane bounds
  const dists = [8, 16, 28, 48, 80];
  for (let i = 0; i < 16; i++) {
    const ang = (i * Math.PI * 2) / 16;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let clearDist = 80;
    for (let j = 0; j < dists.length; j++) {
      const td = dists[j];
      const tx = px + ca * td, ty = py + sa * td;
      const hitLane = mp.lane && (ty < -30 || ty > 30);
      const hitSolid = typeof solidAt === 'function' ? solidAt(tx, ty, 3.5) : false;
      if (hitLane || hitSolid) {
        clearDist = j === 0 ? 0 : dists[j - 1];
        break;
      }
    }
    out.rays.push(clearDist);
  }

  return out;
})()`;

async function perceive(page) {
  return page.evaluate((code) => window.__deep.run(code), PERCEIVE_FN);
}

module.exports = { perceive };
