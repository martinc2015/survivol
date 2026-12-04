const { test, expect } = require('@playwright/test');
const { chromium, openDeep, deep, api } = require('./helpers');

let browser, h, page;
test.beforeAll(async () => { browser = await chromium.launch(); h = await openDeep(browser); page = h.page; });
test.afterAll(async () => { await h.ctx.close(); await browser.close(); });

const WEAPONS = ['spark', 'dagger', 'hoz', 'prisma', 'rayo', 'pulse', 'orb', 'arco', 'fuego', 'espada', 'zarza', 'luz', 'craneo', 'frasco', 'pico'];

async function resetLab() {
  await api(page, 'newRun', 'bosque');
  await deep(page, `__deep.stopSpawns(); enemies.length=0; __svTest.setInvincible(true);
    gear.w.length=0; gear.p.length=0; player.face=1; player.ax=1; player.ay=0; recalc();`);
}

async function putWeapon(id, { lv = 1, evo = false } = {}) {
  await deep(page, `addWeapon('${id}'); recalc(); const w=gear.w[0]; w.lv=${lv}; w.evo=${evo}; w.p=wparams(w); w.cd=0; stats.crit=0; stats.critMul=1;`);
}

async function spawnRing(n = 12, dist = 40, hp = 1e9) {  await deep(page, `(()=>{ for(let i=0;i<${n};i++){ const a=i/${n}*TAU; const e=makeEnemy('moth', player.x+Math.cos(a)*${dist}, player.y+Math.sin(a)*${dist}); e.hp=e.maxHp=${hp}; e.sp=0; e.dmg=0; enemies.push(e);} buildGrid(); })()`);
}

async function addMeleeDummy() {
  await deep(page, `(()=>{ const e=makeEnemy('moth', player.x+26, player.y); e.hp=e.maxHp=1e9; e.sp=0; e.dmg=0; enemies.push(e); buildGrid(); })()`);
}

async function totalDamage() {
  return deep(page, 'enemies.reduce((s,e)=>s+Math.max(0,e.maxHp-e.hp),0)');
}

async function simulate(seconds = 4) {
  const frames = Math.round(seconds * 60);
  return deep(page, `(()=>{for(let i=0;i<${frames};i++){ for(const e of enemies) if(e.orbCd>0)e.orbCd-=1/60; weapons(1/60);} return bullets.length})()`);
}

test('Las 15 armas atacan de verdad: daño a nivel 1, a nivel máximo y tras evolucionar', async () => {
  test.setTimeout(180_000);
  const results = [];
  for (const id of WEAPONS) {
    // Nivel 1
    await resetLab();
    await putWeapon(id, { lv: 1 });
    await spawnRing(...(id==='prisma'?[32,30]:[12,40]));
    await addMeleeDummy();
    await simulate(6);
    const d1 = await totalDamage();

    // Nivel máximo (sin evolución)
    await resetLab();
    await putWeapon(id, { lv: 8 });
    await spawnRing(...(id==='prisma'?[32,30]:[12,40]));
    await addMeleeDummy();
    await simulate(6);
    const d8 = await totalDamage();

    // Evolucionada
    await resetLab();
    await putWeapon(id, { lv: 8, evo: true });
    await spawnRing(...(id==='prisma'?[32,30]:[12,40]));
    await addMeleeDummy();
    await simulate(6);
    const devo = await totalDamage();

    const info = await deep(page, `JSON.stringify({name:WDEF['${id}'].name, evo:WDEF['${id}'].evo.name, p:gear.w[0].p})`);
    results.push({ id, d1, d8, devo, info: JSON.parse(info) });
    expect.soft(d1, `${id} (${JSON.parse(info).name}) no produjo daño a nivel 1`).toBeGreaterThan(0);
    expect.soft(d8, `${id} no produjo daño a nivel 8`).toBeGreaterThan(0);
    expect.soft(devo, `${id} evolucionada no produjo daño`).toBeGreaterThan(0);
    // La evolución debería superar o igualar el nivel 8. Se tolera ruido en armas de trayectoria aleatoria (prisma).
    expect.soft(devo, `${id}: evolución notablemente más débil que nivel 8 (${devo} < ${d8})`).toBeGreaterThanOrEqual(d8 * 0.5);
  }
  console.table(results.map(r => ({ arma: r.id, lv1: Math.round(r.d1), lv8: Math.round(r.d8), evo: Math.round(r.devo), nombre: r.info.name })));
  console.log('WEAPON_RESULTS', JSON.stringify(results.map(r => ({ id: r.id, name: r.info.name, evoName: r.info.evo, lv1Dmg4s: Math.round(r.d1), lv8Dmg4s: Math.round(r.d8), evoDmg4s: Math.round(r.devo), evoParams: r.info.p })), null, 2));
});

test('Cada arma produce daño real y sus efectos (proyectiles, anillos, zonas, rayos o impactos instantáneos)', async () => {
  test.setTimeout(120_000);
  const report = [];
  for (const id of WEAPONS) {
    await resetLab();
    await putWeapon(id, { lv: 1 });
    await spawnRing(...(id==='prisma'?[32,30]:[8,45]));
    await addMeleeDummy();
    await deep(page, `buildGrid(); enemies.forEach(e=>{e.hp=e.maxHp=1e9});`);
    const effect = await deep(page, `(()=>{
      let max={b:0,r:0,p:0,s:0,l:0,bo:0};
      for(let i=0;i<300;i++){ for(const e of enemies) if(e.orbCd>0)e.orbCd-=1/60; weapons(1/60);
        max.b=Math.max(max.b,bullets.length);max.r=Math.max(max.r,rings.length);max.p=Math.max(max.p,patches.length);
        max.s=Math.max(max.s,strikes.length);max.l=Math.max(max.l,lobs.length);max.bo=Math.max(max.bo,bolts.length);}
      const dmg=enemies.reduce((s,e)=>s+Math.max(0,e.maxHp-e.hp),0);
      return {max,dmg};
    })()`);
    report.push({ id, ...effect });
    const any = effect.dmg > 0 || Object.values(effect.max).some(v => v > 0);
    expect.soft(any, `${id} no produjo ningún efecto ni daño medible`).toBeTruthy();
    expect.soft(effect.dmg, `${id} no aplicó daño a los enemigos`).toBeGreaterThan(0);
  }
  console.log('PROJECTILE_REPORT', JSON.stringify(report, null, 2));
});
