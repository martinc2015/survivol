// Upgrade & level-up selection policy for Survivol survival bot.
// Scores each option based on real metadata, current gear, HP, elapsed time, and strategy.

const HIGH_TIER_WEAPONS = new Set(['orb', 'pulse', 'arco', 'fuego', 'rayo', 'luz', 'craneo', 'hoz', 'spark']);
const DEFENSIVE_PASSIVES = new Set(['corazon', 'savia', 'botas']);
const OFFENSIVE_PASSIVES = new Set(['aceite', 'mecha', 'espejo', 'lente', 'ojo', 'pluma', 'obsidiana']);
const UTILITY_PASSIVES = new Set(['iman', 'botas']);

function scoreOption(opt, state, strategy) {
  const p = state.player || { hp: 15, maxHp: 15 };
  const hpRatio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
  const wIds = new Set(state.gear.w.map(w => w.id));
  const pIds = new Set(state.gear.p.map(x => x.id));
  const neededForEvo = new Set(state.gear.w.filter(w => !w.evo && w.need).map(w => w.need));

  // Relic choices are rare and strong
  if (opt.type === 'relic') return 900;

  // Evolutions are top priority
  if (opt.type === 'evo') return 1000;

  // Heal option
  if (opt.type === 'heal') {
    if (hpRatio < 0.35) return 850;
    if (hpRatio < 0.60) return strategy === 'evasiva' ? 600 : 320;
    return 15;
  }

  if (opt.type === 'gold') return 10;

  // Existing weapon upgrade
  if (opt.type === 'w' && wIds.has(opt.id)) {
    const wObj = state.gear.w.find(w => w.id === opt.id);
    let score = 260 + (wObj ? wObj.lv * 18 : 0);
    if (wObj && wObj.need && pIds.has(wObj.need)) score += 90; // Closer to evolution!
    if (HIGH_TIER_WEAPONS.has(opt.id)) score += 35;
    if (strategy === 'agresiva') score += 30;
    return score;
  }

  // New weapon
  if (opt.type === 'w' && !wIds.has(opt.id)) {
    let score = 180;
    if (HIGH_TIER_WEAPONS.has(opt.id)) score += 55;
    if (opt.evoNeed && pIds.has(opt.evoNeed)) score += 50;
    if (state.gear.w.length < 2) score += 90; // Build arsenal early
    else if (state.gear.w.length < 3) score += 45;
    if (strategy === 'agresiva' || strategy === 'equilibrada') score += 20;
    return score;
  }

  // Passive
  if (opt.type === 'p') {
    let score = 150;
    const isExisting = pIds.has(opt.id);
    if (neededForEvo.has(opt.id)) {
      // Unlocks evolution for an equipped weapon!
      score += isExisting ? 140 : 300;
    }
    if (DEFENSIVE_PASSIVES.has(opt.id)) {
      score += (hpRatio < 0.80 || strategy === 'evasiva') ? 190 : 140;
      if (opt.id === 'botas') score += 110; // Speed helps kiting on all strategies
      if (opt.id === 'corazon') score += 150; // +20 max HP + 20 heal prevents one-shots!
      if (opt.id === 'savia') score += 100; // Sustain
      // Early game: survivability is king
      if (state.level <= 6) score += 60;
    }
    if (OFFENSIVE_PASSIVES.has(opt.id)) {
      score += (strategy === 'agresiva' || strategy === 'equilibrada') ? 75 : 40;
      if (opt.id === 'espejo' || opt.id === 'mecha' || opt.id === 'aceite') score += 35;
    }
    if (UTILITY_PASSIVES.has(opt.id)) {
      if (opt.id === 'iman') score += (strategy === 'recoleccion' ? 120 : 70);
    }
    if (isExisting) score += 25;
    return score;
  }

  return 50;
}

function chooseUpgrade(state, strategy) {
  if (!state.choice || !state.choice.opts || !state.choice.opts.length) return { idx: 0, reason: 'default' };
  let best = null;
  for (const opt of state.choice.opts) {
    const score = scoreOption(opt, state, strategy);
    if (!best || score > best.score) {
      best = { idx: opt.idx, score, opt };
    }
  }
  return {
    idx: best.idx,
    name: best.opt.name,
    type: best.opt.type,
    id: best.opt.id,
    score: best.score,
    reason: `${best.opt.type}:${best.opt.id || best.opt.name} (score=${Math.round(best.score)})`
  };
}

module.exports = { chooseUpgrade, scoreOption };

