// 07 — Estabilidad y transiciones de estado. Combina simulación determinista (__deep.frame)
// con la interfaz real (overlays, teclado). No modifica el juego.
const { test, expect } = require('@playwright/test');
const { chromium, openDeep, api, snap } = require('./helpers');

async function newRun(page, map = 'bosque') {
  await api(page, 'newRun', map);
  await page.waitForTimeout(150);
}

test.describe('Estabilidad', () => {
  test('60 s de simulación con oleadas reales: sin NaN, sin errores y arrays acotados', async () => {
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await newRun(page);
    const r = await page.evaluate(() => window.__deep.run(`(()=>{
      __svTest.setInvincible(true);
      let picks=0,frameErr=null;
      for(let i=0;i<3600;i++){
        try{
          if(state==='levelup'){
            if(choice&&choice.opts&&choice.opts.length){pick(0);picks++}
            else state='playing';
          }
          if(state==='gameover'||state==='won')break;
          __deep.frame(1/60);
        }catch(e){frameErr=String(e&&e.stack||e);break}
      }
      const num=v=>typeof v==='number'&&isFinite(v);
      const badE=enemies.filter(e=>!num(e.x)||!num(e.y)||!num(e.hp)).length;
      const badB=bullets.filter(b=>!num(b.x)||!num(b.y)).length;
      const badP=particles.filter(p=>!num(p.x)||!num(p.y)).length;
      return {state,elapsed:+elapsed.toFixed(2),kills,level,enemies:enemies.length,bullets:bullets.length,
        particles:particles.length,pickups:pickups.length,gems:pickups.filter(p=>p.type==='gem').length,
        badE,badB,badP,picks,frameErr,
        finite:{px:num(player.x),py:num(player.y),hp:num(player.hp),maxHp:num(player.maxHp)},
        maxEn:MAX_EN};
    })()`));
    console.log('LONG', JSON.stringify(r));
    expect(r.frameErr).toBeNull();
    expect(r.finite).toEqual({ px: true, py: true, hp: true, maxHp: true });
    expect(r.badE + r.badB + r.badP).toBe(0);
    expect(r.state).toBe('playing');
    expect(r.elapsed).toBeGreaterThan(55);
    expect(r.kills).toBeGreaterThan(0);
    expect(r.level).toBeGreaterThan(1);
    expect(r.enemies).toBeLessThanOrEqual(r.maxEn + 20);
    expect(r.particles).toBeLessThanOrEqual(701);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('Pausa/reanudación: el reloj se congela y vuelve a correr', async () => {
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await newRun(page);
    await page.keyboard.press('p');
    await page.waitForTimeout(200);
    expect((await snap(page)).state).toBe('paused');
    expect(await page.evaluate(() => !document.getElementById('pauseOverlay').classList.contains('hidden'))).toBe(true);
    const t1 = (await snap(page)).elapsed;
    await page.waitForTimeout(600);
    const t2 = (await snap(page)).elapsed;
    await page.keyboard.press('p');
    await page.waitForTimeout(150);
    expect((await snap(page)).state).toBe('playing');
    const t3 = (await snap(page)).elapsed;
    await page.waitForTimeout(600);
    const t4 = (await snap(page)).elapsed;
    console.log('PAUSE', JSON.stringify({ t1, t2, t3, t4, frozen: +(t2 - t1).toFixed(3), resumed: +(t4 - t3).toFixed(3) }));
    expect(t2 - t1).toBeLessThan(0.12);
    expect(t4 - t3).toBeGreaterThan(0.35);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('Subida de nivel: overlay, elección real y reanudación', async () => {
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await newRun(page);
    await api(page, 'forceLevelUp');
    await page.waitForSelector('#lvlOverlay:not(.hidden)', { timeout: 5000 });
    const info = await page.evaluate(() => ({
      state: window.__svTest.state,
      cards: document.querySelectorAll('#lvlCards .card').length,
      evo: document.querySelectorAll('#lvlCards .card.evo').length,
      opts: window.__deep.snap().choiceOpts,
    }));
    console.log('LEVELUP', JSON.stringify(info));
    expect(info.state).toBe('levelup');
    expect(info.cards).toBeGreaterThan(0);
    await page.waitForTimeout(400); // lvlLock: 280 ms de protección anti-clic
    await page.click('#lvlCards .card');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__svTest.state)).toBe('playing');
    expect(await page.evaluate(() => document.getElementById('lvlOverlay').classList.contains('hidden'))).toBe(true);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('Cofre: recogerlo abre selección de cofre (no de nivel) y se cierra al elegir', async () => {
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await newRun(page);
    const opened = await page.evaluate(() => window.__deep.run(`(()=>{
      pickups.length=0;
      pickups.push({type:'chest',x:player.x,y:player.y,v:1,t:0,pull:false,sp:0,relic:false});
      for(let i=0;i<3;i++)__deep.frame(1/60);
      return {pendChest:pendChest,state:state,hasChoice:!!choice,chest:choice?!!choice.chest:null};
    })()`));
    console.log('CHEST', JSON.stringify(opened));
    expect(opened.pendChest).toBe(1);
    expect(opened.hasChoice).toBe(true);
    expect(opened.chest).toBe(true);
    await page.waitForSelector('#lvlOverlay:not(.hidden)', { timeout: 4000 });
    await page.waitForTimeout(400); // lvlLock
    await page.click('#lvlCards .card');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => window.__deep.run('({state:state,pendChest:pendChest,open:!$("lvlOverlay").classList.contains("hidden")})'));
    console.log('CHEST-AFTER', JSON.stringify(after));
    expect(after.state).toBe('playing');
    expect(after.pendChest).toBe(0);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('Fin de partida → menú → nueva partida conserva el guardado', async () => {
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await newRun(page);
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null'));
    await api(page, 'finishRun', false);
    await page.waitForTimeout(200);
    const end = await page.evaluate(() => ({ state: window.__svTest.state, ov: window.__svTest.overlays }));
    console.log('END', JSON.stringify(end));
    expect(end.state).toBe('gameover');
    expect(end.ov.endOverlay).toBe(true);
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null'));
    expect(after.stats.games).toBeGreaterThanOrEqual((before && before.stats ? before.stats.games : 0));
    await page.click('#endMenuBtn');
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => window.__svTest.state)).toBe('cover');
    await api(page, 'newRun', 'bosque');
    await page.waitForTimeout(200);
    const fresh = await snap(page);
    expect(fresh.state).toBe('playing');
    expect(fresh.level).toBe(1);
    expect(fresh.elapsed).toBeLessThan(1.5);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('Muerte masiva de 800 enemigos: sin NaN ni excepciones', async () => {
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await newRun(page);
    const r = await page.evaluate(() => window.__deep.run(`(()=>{
      __deep.stopSpawns();__svTest.setInvincible(true);
      enemies.length=0;
      for(let i=0;i<800;i++){const e=makeEnemy('moth',player.x+rand(-200,200),player.y+rand(-200,200));e.hp=e.maxHp=10;enemies.push(e)}
      buildGrid();
      let err=null;
      try{for(let i=0;i<10;i++)__deep.frame(1/60);for(const e of enemies.slice())damageEnemy(e,1e6,0,0);for(let i=0;i<30;i++)__deep.frame(1/60)}catch(e){err=String(e&&e.stack||e)}
      const num=v=>typeof v==='number'&&isFinite(v);
      return {err,enemies:enemies.length,kills,particles:particles.length,
        bad:enemies.filter(e=>!num(e.x)||!num(e.y)||!num(e.hp)).length,
        coins:num(coins),xp:num(xp),hp:num(player.hp)};
    })()`));
    console.log('MASSKILL', JSON.stringify(r));
    expect(r.err).toBeNull();
    expect(r.bad).toBe(0);
    expect(r.coins).toBe(true);
    expect(r.xp).toBe(true);
    expect(r.hp).toBe(true);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });
});
