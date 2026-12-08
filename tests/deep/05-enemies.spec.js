const { test, expect } = require('@playwright/test');
const { chromium, openDeep, deep, api } = require('./helpers');

let browser, h, page;
test.beforeAll(async () => { browser = await chromium.launch(); h = await openDeep(browser); page = h.page; });
test.afterAll(async () => { await h.ctx.close(); await browser.close(); });

async function lab(map = 'bosque') {
  await api(page, 'newRun', map);
  await deep(page, `__deep.stopSpawns(); enemies.length=0; eshots.length=0; particles.length=0; __svTest.setInvincible(true); gear.w.length=0; gear.p.length=0; recalc();`);
}

test('Las 302 clases de enemigo se instancian con datos válidos y sprites', async () => {
  await lab();
  const inv = await page.evaluate(() => window.__deep.run(`(()=>{
    const bad=[],missingSprite=[],nan=[];
    const ids=Object.keys(KIND);
    for(const id of ids){
      const K=KIND[id];
      if(!SETS[id]||!SETS[id][0]||!SETS[id][0][0]) missingSprite.push(id);
      if(!K.name||typeof K.name!=='string') bad.push(id+':name');
      if(!(K.hp>0)) bad.push(id+':hp='+K.hp);
      if(!(K.r>0)) bad.push(id+':r='+K.r);
      if(!(K.dmg>=0)) bad.push(id+':dmg='+K.dmg);
      if(!(K.xp>=0)) bad.push(id+':xp='+K.xp);
      if(!Array.isArray(K.sp)||K.sp.length!==2||!(K.sp[0]>0)||!(K.sp[1]>0)) bad.push(id+':sp='+JSON.stringify(K.sp));
      if(!Array.isArray(K.col)||K.col.length<3) bad.push(id+':col');
      for(const v of [K.hp,K.r,K.dmg,K.xp,K.anim]) if(!Number.isFinite(v)) nan.push(id+':'+v);
      if(K.brood&&(!KIND[K.brood[0]]||!(K.brood[1]>0))) bad.push(id+':brood='+JSON.stringify(K.brood));
      if(K.minion&&!KIND[K.minion]) bad.push(id+':minion='+K.minion);
      if(!['walk','hop','dash','fly','float','slither'].includes(K.mode)) bad.push(id+':mode='+K.mode);
    }
    // Instanciar cada clase realmente (sin dejarlas en el array)
    const spawnErrors=[];
    for(const id of ids){
      try{ const e=makeEnemy(id,0,0); if(!e||!Number.isFinite(e.hp)||e.hp<=0) spawnErrors.push(id); }
      catch(err){ spawnErrors.push(id+':'+err.message); }
    }
    return {n:ids.length,bad,missingSprite,nan,spawnErrors};
  })()`));
  console.log('ENEMY_KINDS', JSON.stringify({ total: inv.n, invalidos: inv.bad.length, sinSprite: inv.missingSprite.length, erroresAlInstanciar: inv.spawnErrors.length, nan: inv.nan.length }, null, 2));
  expect(inv.n, 'número de clases KIND').toBe(302);
  expect(inv.bad, 'datos inválidos: ' + inv.bad.slice(0, 30).join(', ')).toEqual([]);
  expect(inv.missingSprite, 'sin sprites: ' + inv.missingSprite.slice(0, 30).join(', ')).toEqual([]);
  expect(inv.nan, 'valores no finitos: ' + inv.nan.slice(0, 30).join(', ')).toEqual([]);
  expect(inv.spawnErrors, 'errores al instanciar: ' + inv.spawnErrors.slice(0, 30).join(', ')).toEqual([]);
});

test('Modos de movimiento: los 6 modos desplazan realmente al enemigo hacia el jugador', async () => {
  await lab();
  const res = await page.evaluate(() => window.__deep.run(`(()=>{
    const modes={}, samples={};
    for(const id in KIND){const m=KIND[id].mode; if(!samples[m]) samples[m]=id;}
    for(const m in samples){
      enemies.length=0;
      const e=makeEnemy(samples[m], player.x+180, player.y+40);
      e.sp=40; e.dmg=0; enemies.push(e);
      const x0=e.x,y0=e.y;
      for(let i=0;i<60;i++) updateEnemies(1/60);
      modes[m]={kind:samples[m], moved:Math.hypot(e.x-x0,e.y-y0), startDist:Math.hypot(x0-player.x,y0-player.y), endDist:Math.hypot(e.x-player.x,e.y-player.y)};
    }
    return modes;
  })()`));
  console.log('MOVEMENT_MODES', JSON.stringify(res, null, 2));
  for (const [mode, r] of Object.entries(res)) {
    expect.soft(r.moved, `modo ${mode} (${r.kind}) no se movió`).toBeGreaterThan(5);
    expect.soft(r.endDist, `modo ${mode} (${r.kind}) no se acercó al jugador`).toBeLessThan(r.startDist);
  }
});

test('Rasgos de enemigo: armadura, regeneración, división, crías y explosión al morir', async () => {
  await lab();
  const res = await page.evaluate(() => window.__deep.run(`(()=>{
    const out={};
    // armadura: mismo golpe base, con y sin trait
    const plain=makeEnemy('moth',0,0); plain.hp=plain.maxHp=100000;
    const armored=makeEnemy('s_cocodrilo',0,0); armored.hp=armored.maxHp=100000;
    // ambos con el mismo daño, sin críticos
    stats.crit=0; stats.critMul=1;
    damageEnemy(plain,1000,0,0); damageEnemy(armored,1000,0,0);
    out.armor={plain:100000-plain.hp, armored:100000-armored.hp, trait:armored.tr};
    // regeneración: no matar, bajar hp y dejar 2 s
    const regen=makeEnemy('s_tortuga',0,0); regen.sp=0; regen.hp=regen.maxHp*.5; enemies.length=0; enemies.push(regen);
    const hp0=regen.hp;
    for(let i=0;i<120;i++) updateEnemies(1/60);
    out.regen={trait:regen.tr,hp0,hp1:regen.hp};
    // split
    enemies.length=0; const sp=makeEnemy('f_gusano',0,0); sp.hp=1; enemies.push(sp);
    damageEnemy(sp,9999,0,0);
    out.split={trait:sp.tr,children:enemies.filter(e=>e.kid).length,total:enemies.length};
    // brood
    enemies.length=0; const br=makeEnemy('ci_mutante',0,0); br.hp=1; enemies.push(br);
    damageEnemy(br,9999,0,0);
    out.brood={trait:br.tr,children:enemies.filter(e=>!e.dead).length,brood:br.K.brood};
    // volátil: partículas y daño si está cerca
    enemies.length=0; particles.length=0; player.hp=player.maxHp; player.inv=0; player._testInv=false;
    const vo=makeEnemy('en_fatuo',player.x+10,player.y); vo.hp=1; enemies.push(vo);
    const hpBefore=player.hp;
    damageEnemy(vo,9999,0,0);
    out.volatile={trait:vo.tr,particles:particles.length,playerHpBefore:hpBefore,playerHpAfter:player.hp};
    player._testInv=true;
    return out;
  })()`));
  console.log('TRAITS', JSON.stringify(res, null, 2));
  expect(res.armor.trait).toBe('armor');
  expect(res.armor.armored).toBeLessThan(res.armor.plain);
  expect(res.armor.armored).toBeGreaterThanOrEqual(Math.round(res.armor.plain * 0.4));
  expect(res.armor.armored).toBeLessThan(res.armor.plain * 0.75);
  expect(res.regen.trait).toBe('regen');
  expect(res.regen.hp1).toBeGreaterThan(res.regen.hp0);
  expect(res.split.trait).toBe('split');
  expect(res.split.children, 'el gusano dividido debe dejar 2 crías').toBe(2);
  expect(res.brood.trait).toBe('brood');
  expect(res.brood.children, 'el mutante debe soltar 4 crías').toBe(4);
  expect(res.volatile.trait).toBe('volatile');
  expect(res.volatile.particles, 'la explosión debe generar partículas').toBeGreaterThan(0);
  expect.soft(res.volatile.playerHpAfter, 'la explosión cercana debería dañar al jugador').toBeLessThan(res.volatile.playerHpBefore);
});

test('Disparos enemigos: se generan a distancia y hieren al jugador; la invulnerabilidad los bloquea', async () => {
  await lab();
  // Proyectil directo contra el jugador
  const hit = await page.evaluate(() => window.__deep.run(`(()=>{
    player.hp=player.maxHp; player.inv=0; player._testInv=false;
    eshots.length=0;
    eshots.push({x:player.x,y:player.y-3,vx:0,vy:0,life:2,dmg:5,col:'#fff'});
    const hp0=player.hp;
    updateEShots(1/60);
    return {hp0,hp1:player.hp,live:eshots.length};
  })()`));
  expect(hit.hp1, 'un proyectil enemigo dentro del jugador debe dañarlo').toBeLessThan(hit.hp0);
  expect(hit.live, 'el proyectil impactado debe desaparecer').toBe(0);

  // Invulnerabilidad de test bloquea el daño
  const inv = await page.evaluate(() => window.__deep.run(`(()=>{
    player.hp=player.maxHp; player.inv=0; player._testInv=true; eshots.length=0;
    eshots.push({x:player.x,y:player.y-3,vx:0,vy:0,life:2,dmg:5,col:'#fff'});
    const hp0=player.hp; updateEShots(1/60);
    return {hp0,hp1:player.hp};
  })()`));
  expect(inv.hp1).toBe(inv.hp0);
  await deep(page, '__svTest.setInvincible(true)');

  // El rasgo shoot genera proyectiles estando cerca
  const shoot = await page.evaluate(() => window.__deep.run(`(()=>{
    enemies.length=0; eshots.length=0;
    const e=makeEnemy('s_craneo',player.x+60,player.y); e.sp=0; e.dmg=5; e.tr='shoot'; e.trT=0; enemies.push(e);
    for(let i=0;i<240;i++) updateEnemies(1/60);
    return {trait:e.tr,eshots:eshots.length};
  })()`));
  expect(shoot.trait).toBe('shoot');
  expect(shoot.eshots, 'un enemigo con rasgo shoot debe disparar').toBeGreaterThan(0);
});

test('El tope de enemigos MAX_EN se respeta globalmente (cluster, anillos, brood/split, jefes)', async () => {
  await lab();
  const res = await page.evaluate(() => window.__deep.run(`(()=>{
    __deep.restoreSpawns();
    enemies.length=0;
    for(let i=0;i<MAX_EN;i++) enemies.push(makeEnemy('moth',rand(-50,50),rand(-50,50)));
    const before=enemies.length;
    spawnCluster();
    const afterCluster=enemies.length;
    // ringEvent / quietRing no deben superar MAX_EN
    enemies.length=0; for(let i=0;i<MAX_EN;i++) enemies.push(makeEnemy('moth',0,0));
    ringEvent('moth',100);
    const afterRing=enemies.length;
    enemies.length=0; for(let i=0;i<MAX_EN;i++) enemies.push(makeEnemy('moth',0,0));
    quietRing('moth',100);
    const afterQuiet=enemies.length;
    // brood: 300 colmenas muertas no deben crear miles
    enemies.length=0; for(let i=0;i<300;i++){const e=makeEnemy('b_colmena',rand(-50,50),rand(-50,50));e.hp=e.maxHp=10;enemies.push(e)}
    for(const e of enemies.slice())damageEnemy(e,1e6,0,0);
    const afterBrood=enemies.length;
    // split
    enemies.length=0; for(let i=0;i<MAX_EN;i++){const e=makeEnemy('b_oruga',rand(-50,50),rand(-50,50));e.hp=e.maxHp=10;enemies.push(e)}
    for(const e of enemies.slice())damageEnemy(e,1e6,0,0);
    const afterSplit=enemies.length;
    // matar libera capacidad y vuelve a spawnear
    enemies.length=0; for(let i=0;i<MAX_EN;i++) enemies.push(makeEnemy('moth',0,0));
    for(let i=0;i<100;i++) enemies[i].dead=true; enemies=compact(enemies,e=>!e.dead);
    const afterKill=enemies.length;
    spawnCluster();
    const afterRefill=enemies.length;
    // invocación de jefe final respeta cap
    enemies.length=0; for(let i=0;i<MAX_EN;i++) enemies.push(makeEnemy('moth',0,0));
    spawnFinal();
    const afterFinal=enemies.length;
    return {MAX_EN,before,afterCluster,afterRing,afterQuiet,afterBrood,afterSplit,afterKill,afterRefill,afterFinal,hasFinal:!!finalBoss};
  })()`));
  console.log('CAP', JSON.stringify(res));
  expect(res.afterCluster, 'spawnCluster no debe superar MAX_EN').toBeLessThanOrEqual(res.MAX_EN);
  expect(res.afterRing, 'ringEvent no debe superar MAX_EN').toBeLessThanOrEqual(res.MAX_EN);
  expect(res.afterQuiet, 'quietRing no debe superar MAX_EN').toBeLessThanOrEqual(res.MAX_EN);
  expect(res.afterBrood, 'brood no debe superar MAX_EN').toBeLessThanOrEqual(res.MAX_EN);
  expect(res.afterSplit, 'split no debe superar MAX_EN').toBeLessThanOrEqual(res.MAX_EN);
  expect(res.afterKill).toBeLessThan(res.MAX_EN);
  expect(res.afterRefill).toBeGreaterThan(res.afterKill);
  expect(res.afterRefill).toBeLessThanOrEqual(res.MAX_EN);
  expect(res.afterFinal).toBeLessThanOrEqual(res.MAX_EN);
  expect(res.hasFinal).toBe(true);
});

test('Escalado por tiempo y dificultad: la vida de un mismo enemigo crece con el reloj y la dificultad', async () => {
  await lab();
  const res = await page.evaluate(() => window.__deep.run(`(()=>{
    const rows=[];
    for(const did of DIFFS.map(d=>d.id)){
      selectedDiff=did; elapsed=0;
      const a=makeEnemy('moth',0,0).maxHp;
      elapsed=600;
      const b=makeEnemy('moth',0,0).maxHp;
      rows.push({diff:did,hp0:a,hp600:b});
    }
    elapsed=0; selectedDiff=DIFFS[0].id;
    return rows;
  })()`));
  console.log('SCALING', JSON.stringify(res));
  for (const r of res) {
    expect.soft(r.hp600, `${r.diff}: la vida debería crecer con el tiempo`).toBeGreaterThan(r.hp0);
  }
  expect(res[1].hp0).toBeGreaterThan(res[0].hp0);
  expect(res[2].hp0).toBeGreaterThan(res[1].hp0);
});

test('Jefes finales: los 10 aparecen, invocan esbirros y al morir dan la victoria', async () => {
  test.setTimeout(120_000);
  const rows = [];
  for (const map of ['bosque', 'desierto', 'selva', 'frondoso', 'encantado', 'ciudad', 'carcel', 'carretera', 'puerto', 'mina']) {
    await lab(map);
    const info = await page.evaluate(m => window.__deep.run(`(()=>{
      __deep.restoreSpawns();
      spawnFinal();
      const b=finalBoss;
      const row={map:'${m}',kind:b&&b.kind,hp:b&&b.hp,maxHp:b&&b.maxHp,boss:!!(b&&b.boss),final:!!(b&&b.K.final),minion:b&&b.K.minion,name:b&&b.K.name};
      return row;
    })()`), map);
    // Invocación de esbirros
    const summon = await page.evaluate(() => window.__deep.run(`(()=>{
      const b=finalBoss; enemies.length=0; enemies.push(b); b.sumT=0; b.hp=b.maxHp;
      for(let i=0;i<3;i++) updateEnemies(1/60);
      return {total:enemies.length,minions:enemies.filter(e=>e!==b).length};
    })()`));
    // Muerte -> winT y finish
    const death = await page.evaluate(() => window.__deep.run(`(()=>{
      const b=finalBoss; b.hp=1; stats.crit=0; damageEnemy(b,99999,0,0);
      return {winT,dead:!!b.dead,state};
    })()`));
    // Avanzar el tiempo de victoria
    const ended = await page.evaluate(() => window.__deep.run(`(()=>{
      if(winT>0){ const w=winT; winT=0.001; update(0.01); winT=w; }
      return {state,winT};
    })()`));
    rows.push({ ...info, summoned: summon.minions, winT: death.winT, dead: death.dead, endedState: ended.state });
    expect.soft(info.final, `${map}: el jefe no está marcado como final`).toBe(true);
    expect.soft(info.boss, `${map}: el jefe no está marcado como boss`).toBe(true);
    expect.soft(info.maxHp, `${map}: vida de jefe inválida`).toBeGreaterThan(0);
    expect.soft(summon.minions, `${map}: el jefe no invocó esbirros`).toBeGreaterThan(0);
    expect.soft(death.winT, `${map}: matar al jefe no activó la ventana de victoria`).toBeGreaterThan(0);
    expect.soft(ended.state, `${map}: la partida no terminó en victoria`).toBe('won');
  }
  console.table(rows.map(r => ({ mapa: r.map, jefe: r.name, vida: Math.round(r.maxHp), esbirros: r.summoned, winT: r.winT, fin: r.endedState })));
  console.log('FINAL_BOSSES', JSON.stringify(rows, null, 2));
});

test('Guardianes: aparecen, tienen patrón y su muerte otorga cofre', async () => {
  await lab();
  const res = await page.evaluate(() => window.__deep.run(`(()=>{
    __deep.restoreSpawns();
    enemies.length=0; pickups.length=0;
    spawnGuardian(900);
    const g=enemies.find(e=>e.kind==='guardian');
    if(!g) return {found:false};
    const originalPat=g.pat;
    // Patrón nova debe generar proyectiles al estar cerca
    g.pat='nova'; g.x=player.x+60; g.y=player.y; g.pts={nova:0.05}; g.t=0; g.sp=0; eshots.length=0;
    for(let i=0;i<220;i++) updateEnemies(1/60);
    const shots=eshots.length;
    // Matarlo debe dejar cofre(s)
    g.hp=1; stats.crit=0; damageEnemy(g,99999,0,0);
    return {found:true,pat:originalPat,patTested:'nova',maxHp:g.maxHp,shots,chests:pickups.filter(p=>p.type==='chest').length,runBoss:run.boss};
  })()`));
  console.log('GUARDIAN', JSON.stringify(res));
  expect(res.found, 'spawnGuardian no creó al guardián').toBe(true);
  expect(res.maxHp).toBeGreaterThan(0);
  expect(res.pat, 'el guardián debe tener un patrón').toBeTruthy();
  expect(res.shots, 'el patrón nova debe generar proyectiles').toBeGreaterThan(0);
  expect(res.chests, 'el guardián debe soltar un cofre').toBeGreaterThan(0);
  expect(res.runBoss).toBeGreaterThanOrEqual(1);
});
