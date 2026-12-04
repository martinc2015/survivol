// Regresiones de los 3 hallazgos de la auditor�a.
// Mezcla laboratorio (__deep, determinista) y producci�n (index.html real sin hooks) seg�n el caso.
const { test, expect } = require('@playwright/test');
const { chromium, openDeep, openProduction, api } = require('./helpers');

test.describe('Regresi�n gemas (cap 320)', () => {
  test('drops dispersos sobre el cap no crean entidades y preservan XP total (l�mite real 320)', async () => {
    const browser = await chromium.launch();
    const h = await openDeep(browser); const page = h.page;
    await api(page, 'newRun', 'bosque');
    const r = await page.evaluate(() => window.__deep.run(`(()=>{
      __deep.stopSpawns(); __svTest.setInvincible(true);
      const countGems=()=>pickups.filter(p=>p.type==='gem').length;
      const xp=()=>pickups.filter(p=>p.type==='gem').reduce((s,p)=>s+p.v,0);
      // l�mite exacto 320 (nunca 321)
      pickups.length=0; for(let i=0;i<319;i++) pickups.push({type:'gem',x:(i%40)*60,y:Math.floor(i/40)*60-9000,v:2,t:0,pull:false,sp:0});
      const xp319=xp(); dropGem(50000,15000,5); const at319={n:countGems(),xp:xp(),xpOk:xp()===xp319+5};
      pickups.length=0; for(let i=0;i<320;i++) pickups.push({type:'gem',x:(i%40)*60,y:Math.floor(i/40)*60-9000,v:2,t:0,pull:false,sp:0});
      const xp320=xp(); dropGem(50000,15000,5); const at320={n:countGems(),xp:xp(),xpOk:xp()===xp320+5};
      pickups.length=0; for(let i=0;i<321;i++) pickups.push({type:'gem',x:(i%40)*60,y:Math.floor(i/40)*60-9000,v:2,t:0,pull:false,sp:0});
      const xp321=xp(); dropGem(50000,15000,5); const at321={n:countGems(),xp:xp(),xpOk:xp()===xp321+5};
      // 1000 dispersos desde 320
      pickups.length=0; for(let i=0;i<320;i++) pickups.push({type:'gem',x:(i%40)*60,y:Math.floor(i/40)*60-9000,v:1,t:0,pull:false,sp:0});
      const xpM=xp(); for(let i=0;i<1000;i++) dropGem(60000+i*60,20000,2); const mass={n:countGems(),xp:xp(),xpOk:xp()===xpM+2000};
      // agrupadas
      pickups.length=0; for(let i=0;i<320;i++) pickups.push({type:'gem',x:(i%40)*60,y:Math.floor(i/40)*60-9000,v:1,t:0,pull:false,sp:0});
      dropGem(0,-9000,7); dropGem(0,-9000,7); const grouped={n:countGems(),xp:xp()};
      return {at319,at320,at321,mass,grouped};
    })()`));
    console.log('GEM-REG', JSON.stringify(r));
    expect(r.at319.n).toBe(320); expect(r.at319.xpOk).toBe(true);
    expect(r.at320.n).toBe(320); expect(r.at320.xpOk).toBe(true); // nunca 321
    expect(r.at321.n).toBe(321); expect(r.at321.xpOk).toBe(true); // sobre cap: fusiona, no crece
    expect(r.mass.n).toBe(320);  expect(r.mass.xpOk).toBe(true);
    expect(r.grouped.n).toBeLessThanOrEqual(320);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });
});

test.describe('Regresi�n registro prematuro de partidas (producci�n real)', () => {
  test('JUGAR no registra partida; salir inmediato no registra; abandono real registra 1 vez', async () => {
    const browser = await chromium.launch();
    const h = await openProduction(browser); const { page } = h;
    const readMeta = () => page.evaluate(() => { const m = JSON.parse(localStorage.getItem('sombras-meta-v1')||'null'); return m ? { games:m.stats&&m.stats.games, best:m.best, ach:Object.keys(m.ach||{}), bank:m.bank } : null; });

    // abrir y navegar a selecci�n: no registra
    console.log('BOOT', JSON.stringify(await readMeta()));
    await page.click('#coverPlay');
    await page.waitForSelector('#mapOverlay:not(.hidden)');
    await page.click('#mapNextBtn');
    await page.waitForSelector('#charOverlay:not(.hidden)');
    console.log('BEFORE-PLAY', JSON.stringify(await readMeta()));
    expect(((await readMeta())||{}).games||0).toBe(0);

    // pulsar JUGAR: no registra partida fantasma
    await page.click('#startCharBtn');
    await page.waitForTimeout(1200);
    const m1 = await readMeta();
    console.log('AFTER-START', JSON.stringify(m1));
    expect(m1.games||0).toBe(0);
    expect((m1.best||{}).bosque).toBeUndefined();
    expect((m1.ach||[]).includes('a_play')).toBe(false);

    // salir inmediatamente tras gameplay real (>1s ya transcurri�): registra 1 vez
    await page.keyboard.press('p');
    await page.waitForTimeout(200);
    await page.click('#quitBtn');
    await page.waitForTimeout(300);
    const m2 = await readMeta();
    console.log('AFTER-QUIT', JSON.stringify(m2));
    expect(m2.games).toBe(1);
    expect((m2.best||{}).bosque).toBeGreaterThanOrEqual(1);

    // iniciar otra vez y salir de nuevo: segunda partida, no duplica fantasma
    await page.click('#coverPlay');
    await page.waitForSelector('#mapOverlay:not(.hidden)');
    await page.click('#mapNextBtn');
    await page.waitForSelector('#charOverlay:not(.hidden)');
    await page.click('#startCharBtn');
    await page.waitForTimeout(1200);
    const m3 = await readMeta();
    console.log('AFTER-START-2', JSON.stringify(m3));
    expect(m3.games).toBe(1); // no increment� al iniciar
    await page.keyboard.press('p');
    await page.waitForTimeout(200);
    await page.click('#quitBtn');
    await page.waitForTimeout(300);
    const m4 = await readMeta();
    console.log('AFTER-QUIT-2', JSON.stringify(m4));
    expect(m4.games).toBe(2);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('desbloqueo del segundo mapa: no al pulsar JUGAR, s� tras terminar partida real', async () => {
    const browser = await chromium.launch();
    const h = await openProduction(browser); const { page } = h;
    const getLocks = async () => {
      await page.click('#coverPlay');
      await page.waitForSelector('#mapOverlay:not(.hidden)');
      return page.evaluate(() => [...document.querySelectorAll('#mapCards .mrow')].slice(0,3).map(b => ({ t: b.innerText.split('\n')[0].replace(/^[^A-Za-z0-9�������������� ]+\s*/,'').trim(), lock: b.classList.contains('lockmap') })));
    };
    // estado inicial
    let locks = await getLocks();
    console.log('LOCKS-BOOT', JSON.stringify(locks));
    expect(locks[1].lock).toBe(true);

    // iniciar y salir inmediato sin gameplay real (<1s): no desbloquea
    await page.click('#mapNextBtn'); await page.waitForSelector('#charOverlay:not(.hidden)');
    await page.click('#startCharBtn');
    await page.waitForTimeout(200); // < 1s
    await page.keyboard.press('p'); await page.waitForTimeout(150); await page.click('#quitBtn'); await page.waitForTimeout(250);
    locks = await getLocks();
    console.log('LOCKS-AFTER-IMMEDIATE', JSON.stringify(locks));
    expect(locks[1].lock).toBe(true);

    // jugar de verdad y abandonar: desbloquea
    await page.click('#mapNextBtn'); await page.waitForSelector('#charOverlay:not(.hidden)');
    await page.click('#startCharBtn');
    await page.waitForTimeout(1200);
    await page.keyboard.press('p'); await page.waitForTimeout(200); await page.click('#quitBtn'); await page.waitForTimeout(300);
    locks = await getLocks();
    console.log('LOCKS-AFTER-REAL', JSON.stringify(locks));
    expect(locks[1].lock).toBe(false);
    expect(locks[2].lock).toBe(true); // tercero sigue bloqueado

    // persiste tras recargar
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(400);
    locks = await getLocks();
    console.log('LOCKS-RELOAD', JSON.stringify(locks));
    expect(locks[1].lock).toBe(false);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });
});

test.describe('Regresi�n l�mite global de enemigos (MAX_EN=650)', () => {
  test('ninguna fuente supera MAX_EN y liberar espacio permite reponer', async () => {
    const browser = await chromium.launch();
    const h = await openDeep(browser); const page = h.page;
    await api(page, 'newRun', 'bosque');
    const r = await page.evaluate(() => window.__deep.run(`(()=>{
      __deep.stopSpawns(); __svTest.setInvincible(true);
      const fill=(n)=>{enemies.length=0; for(let i=0;i<n;i++) enemies.push(makeEnemy('moth',rand(-50,50),rand(-50,50)));}
      fill(MAX_EN); const atCap=enemies.length;
      __deep.restoreSpawns(); spawnCluster(); const afterCluster=enemies.length;
      ringEvent('moth',100); const afterRing=enemies.length;
      quietRing('moth',100); const afterQuiet=enemies.length;
      __deep.stopSpawns();
      // brood/split no superan
      enemies.length=0; for(let i=0;i<MAX_EN;i++){const e=makeEnemy('b_colmena',rand(-50,50),rand(-50,50));e.hp=e.maxHp=10;enemies.push(e)}
      for(const e of enemies.slice())damageEnemy(e,1e6,0,0);
      const afterBrood=enemies.length;
      // liberar y reponer
      enemies.length=0; fill(MAX_EN);
      for(let i=0;i<100;i++) enemies[i].dead=true; enemies=compact(enemies,e=>!e.dead);
      const freed=enemies.length; __deep.restoreSpawns(); spawnCluster(); __deep.stopSpawns(); const refilled=enemies.length;
      return {MAX_EN,atCap,afterCluster,afterRing,afterQuiet,afterBrood,freed,refilled};
    })()`));
    console.log('CAP-REG', JSON.stringify(r));
    for (const k of ['afterCluster','afterRing','afterQuiet','afterBrood','refilled']) expect(r[k]).toBeLessThanOrEqual(r.MAX_EN);
    expect(r.freed).toBeLessThan(r.MAX_EN);
    expect(r.refilled).toBeGreaterThan(r.freed);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });
});
