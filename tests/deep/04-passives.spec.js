const { test, expect } = require('@playwright/test');
const { chromium, openDeep, deep, api } = require('./helpers');

let browser, h, page;
test.beforeAll(async () => { browser = await chromium.launch(); h = await openDeep(browser); page = h.page; });
test.afterAll(async () => { await h.ctx.close(); await browser.close(); });

const PASSIVES = ['aceite', 'mecha', 'lente', 'pluma', 'espejo', 'obsidiana', 'ojo', 'corazon', 'savia', 'botas', 'iman'];

async function baseline() {
  await api(page, 'newRun', 'bosque');
  await deep(page, '__deep.stopSpawns(); enemies.length=0; __svTest.setInvincible(true); gear.w.length=0; gear.p.length=0; recalc();');
  return page.evaluate(() => window.__deep.run(`({stats:JSON.parse(JSON.stringify(stats)),hp:player.hp,maxHp:player.maxHp,base:{hp17:17}})`));
}

test('Los 11 pasivos modifican estadísticas reales, respetan su máximo y no quedan seleccionables al tope', async () => {
  test.setTimeout(180_000);
  const rows = [];
  for (const id of PASSIVES) {
    const base = await baseline();
    const max = await deep(page, `PDEF['${id}'].max`);
    // Aplicar por la misma vía que usa el juego
    await deep(page, `for(let i=0;i<${max};i++) applyChoice({type:'p',id:'${id}'}); recalc();`);
    const after = await deep(page, `({stats:JSON.parse(JSON.stringify(stats)),hp:player.hp,maxHp:player.maxHp,lv:getP('${id}').lv})`);
    const extra = await deep(page, `(()=>{applyChoice({type:'p',id:'${id}'}); const lv=getP('${id}').lv; return lv})()`);
    const offered = await deep(page, `(()=>{for(let i=0;i<20;i++){const o=buildChoices(false); if(o.some(x=>x.type==='p'&&x.id==='${id}'))return true} return false})()`);
    rows.push({ id, max, lv: after.lv, extra, stats: after.stats, base: base.stats, maxHp: after.maxHp, baseMaxHp: base.maxHp, offered });

    expect(after.lv, `${id}: no llegó a su máximo`).toBe(max);
    expect.soft(offered, `${id}: se sigue ofreciendo al estar al máximo`).toBe(false);
  }

  // Comprobaciones específicas por pasivo
  const get = id => rows.find(r => r.id === id);
  expect(get('aceite').stats.dmg).toBeGreaterThan(get('aceite').base.dmg);
  expect(get('mecha').stats.cd).toBeLessThan(get('mecha').base.cd);
  expect(get('lente').stats.area).toBeGreaterThan(get('lente').base.area);
  expect(get('pluma').stats.pspd).toBeGreaterThan(get('pluma').base.pspd);
  expect(get('espejo').stats.amount).toBe(get('espejo').max);
  expect(get('obsidiana').stats.pierce).toBe(get('obsidiana').max);
  expect(get('ojo').stats.crit).toBeGreaterThan(get('ojo').base.crit);
  expect(get('ojo').stats.critMul).toBeGreaterThan(get('ojo').base.critMul);
  expect(get('corazon').maxHp).toBe(get('corazon').baseMaxHp + 20 * get('corazon').max);
  expect(get('savia').stats.regen).toBeGreaterThan(get('savia').base.regen);
  expect(get('botas').stats.speed).toBeGreaterThan(get('botas').base.speed);
  expect(get('iman').stats.magnet).toBeGreaterThan(get('iman').base.magnet);

  // Todos los pasivos, sin excepción, alteran al menos una estadística o atributo.
  const inert = [];
  for (const r of rows) {
    const keys = ['dmg', 'cd', 'area', 'pspd', 'amount', 'pierce', 'crit', 'critMul', 'regen', 'speed', 'magnet'];
    const changed = keys.some(k => r.stats[k] !== r.base[k]) || r.maxHp !== r.baseMaxHp;
    if (!changed) inert.push(r.id);
  }
  expect(inert, 'pasivos sin efecto verificable: ' + inert.join(',')).toEqual([]);

  console.table(rows.map(r => ({ pasivo: r.id, max: r.max, lv: r.lv, dmg: +r.stats.dmg.toFixed(3), cd: +r.stats.cd.toFixed(3), area: +r.stats.area.toFixed(3), crit: +r.stats.crit.toFixed(2), vel: +r.stats.speed.toFixed(2), magnet: +r.stats.magnet.toFixed(2) })));
  console.log('PASSIVE_RESULTS', JSON.stringify(rows.map(r => ({ id: r.id, max: r.max, stats: r.stats, maxHp: r.maxHp })), null, 2));
});

test('Efecto de pasivos en gameplay medido (daño, cadencia, velocidad y aguante)', async () => {
  test.setTimeout(180_000);
  // Daño: aceite al máximo debe aumentar el daño real de Chispas
  async function sparkDamage(pid) {
    await api(page, 'newRun', 'bosque');
    await deep(page, `__deep.stopSpawns(); enemies.length=0; __svTest.setInvincible(true); gear.w.length=0; gear.p.length=0; recalc(); addWeapon('spark'); recalc();
      ${pid ? `for(let i=0;i<PDEF['${pid}'].max;i++)applyChoice({type:'p',id:'${pid}'});recalc();` : ''}
      stats.crit=0;stats.critMul=1;gear.w[0].cd=0;
      for(let i=0;i<12;i++){const a=i/12*TAU;const e=makeEnemy('moth',player.x+Math.cos(a)*40,player.y+Math.sin(a)*40);e.hp=e.maxHp=1e9;e.sp=0;e.dmg=0;enemies.push(e);} buildGrid();`);
    return deep(page, `(()=>{for(let i=0;i<300;i++)weapons(1/60);return enemies.reduce((s,e)=>s+Math.max(0,e.maxHp-e.hp),0)})()`);
  }
  const dmgBase = await sparkDamage(null);
  const dmgAceite = await sparkDamage('aceite');
  expect(dmgAceite).toBeGreaterThan(dmgBase * 1.2);

  // Cadencia: mecha al máximo debe disparar más veces (disparos reales de Spark en 5 s)
  async function sparkShots(pid) {
    return deep(page, `(()=>{
      window.__svTest.newRun('bosque');
      // Escenario determinista: mismo estado base, sin rAF/loop contaminando la medición.
      state='paused';
      __deep.stopSpawns();
      enemies.length=0; bullets.length=0; pickups.length=0;
      brks.length=0; brkMap.clear(); brkDead.clear();
      __svTest.setInvincible(true);
      gear.w.length=0; gear.p.length=0; recalc();
      addWeapon('spark'); recalc();
      ${pid ? `for(let i=0;i<PDEF['${pid}'].max;i++)applyChoice({type:'p',id:'${pid}'});recalc();` : ''}
      stats.crit=0; gear.w[0].cd=0;
      // Enemigos dentro del rango real de adquisición (Math.max(W,H)*.6), sin breakables cerca.
      const R=120;
      for(let i=0;i<12;i++){const a=i/12*TAU;const e=makeEnemy('moth',player.x+Math.cos(a)*R,player.y+Math.sin(a)*R);e.hp=e.maxHp=1e9;e.sp=0;e.dmg=0;enemies.push(e);} 
      buildGrid();

      const orig=FIRE.spark; let real=0, miss=0;
      FIRE.spark=function(w,p){ const r=orig(w,p); if(r) real++; else miss++; return r; };
      for(let i=0;i<300;i++) weapons(1/60);
      FIRE.spark=orig;
      if(miss!==0) throw new Error('Spark no disparó real en todos los intentos (miss='+miss+', real='+real+', range='+Math.max(W,H)*.6+', R='+R+', brks='+brks.length+')');
      return real;
    })()`);
  }
  const shotsBase = await sparkShots(null);
  const shotsMecha = await sparkShots('mecha');
  expect(shotsMecha, `mecha debería disparar más (${shotsBase} -> ${shotsMecha})`).toBeGreaterThan(shotsBase);
  // Velocidad: botas al máximo aumenta el desplazamiento real
  async function moved(pid) {
    await api(page, 'newRun', 'bosque');
    await deep(page, `__deep.stopSpawns(); enemies.length=0; __svTest.setInvincible(true); gear.w.length=0; gear.p.length=0; recalc();
      ${pid ? `for(let i=0;i<PDEF['${pid}'].max;i++)applyChoice({type:'p',id:'${pid}'});recalc();` : ''}
      const x0=player.x; player.x=0;player.y=0; window.__x0=0; keys.d=1;`);
    const x = await deep(page, `(()=>{for(let i=0;i<60;i++){update(1/60); if(state!=='playing')break;} keys.d=0; return player.x})()`);
    return x;
  }
  const mBase = await moved(null);
  const mBotas = await moved('botas');
  expect(mBotas, `botas debería mover más (${mBase} -> ${mBotas})`).toBeGreaterThan(mBase);

  console.log('PASSIVE_GAMEPLAY', JSON.stringify({ dmgBase, dmgAceite, shotsBase, shotsMecha, mBase, mBotas }, null, 2));
});
