// 06 — Rendimiento, límites y estrés. Laboratorio: se construyen escenarios con __deep.frame()
// (update+render deterministas) y se mide el costo por cuadro. No es una partida natural.
const { test, expect } = require('@playwright/test');
const { openDeep, api } = require('./helpers');

async function setup(page) {
  await api(page, 'newRun', 'bosque');
  return page.evaluate(() => window.__deep.run('__deep.stopSpawns();__svTest.setInvincible(true);'));
}

function stats(arr) {
  const t = arr.slice().sort((a, b) => a - b);
  return {
    avg: t.reduce((s, v) => s + v, 0) / t.length,
    p50: t[Math.floor(t.length * 0.5)],
    p95: t[Math.floor(t.length * 0.95)],
    max: t[t.length - 1],
  };
}

test.describe('Rendimiento', () => {
  test('Estrés de enemigos 100/250/400/650: tiempos de cuadro y tope MAX_EN', async () => {
    const { chromium } = require('@playwright/test');
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await setup(page);
    const out = [];
    for (const n of [100, 250, 400, 650]) {
      const r = await page.evaluate((n) => window.__deep.run(`(()=>{
        enemies.length=0;bullets.length=0;pickups.length=0;particles.length=0;eshots.length=0;events=[];
        for(let i=0;i<${n};i++){const e=makeEnemy('moth',player.x+rand(-260,260),player.y+rand(-160,160));e.hp=e.maxHp=1e9;e.dmg=0;e.sp=25;e.tr='';enemies.push(e)}
        for(let i=0;i<700;i++)addP(player.x+rand(-100,100),player.y+rand(-100,100),rand(-10,10),rand(-10,10),10,'#fff',0,1);
        buildGrid();
        for(let i=0;i<20;i++)__deep.frame(1/60);
        const t=[];for(let i=0;i<90;i++){const a=performance.now();__deep.frame(1/60);t.push(performance.now()-a)}
        return {counted:enemies.length,t:t};
      })()`), n);
      const s = stats(r.t);
      out.push({ n, counted: r.counted, ...s });
      console.log(`STRESS n=${n}`, JSON.stringify({ counted: r.counted, avg: +s.avg.toFixed(2), p50: +s.p50.toFixed(2), p95: +s.p95.toFixed(2), max: +s.max.toFixed(2) }));
      expect(r.counted).toBe(n);
      expect(s.p95, `p95 a ${n} enemigos`).toBeLessThan(40);
    }
    expect(out[3].p95).toBeGreaterThan(out[0].p95 * 0.5);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('Partículas: el tope de 700 se respeta (máximo 701)', async () => {
    const { chromium } = require('@playwright/test');
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await setup(page);
    const r = await page.evaluate(() => window.__deep.run(`(()=>{
      particles.length=0;
      for(let i=0;i<5000;i++)addP(player.x,player.y,rand(-10,10),rand(-10,10),5,'#fff',0,1);
      const after=particles.length;
      for(let i=0;i<10;i++)__deep.frame(1/60);
      return {after,afterFrames:particles.length};
    })()`));
    console.log('PARTICLES', JSON.stringify(r));
    expect(r.after).toBeLessThanOrEqual(701);
    expect(r.afterFrames).toBeLessThanOrEqual(701);
    await h.ctx.close(); await browser.close();
  });

  test('Gemas: el tope se respeta tambi�n con gemas dispersas y se preserva el XP total', async () => {
    const { chromium } = require('@playwright/test');
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await setup(page);
    const r = await page.evaluate(() => window.__deep.run(`(()=>{
      pickups.length=0;
      // 321 gemas separadas 60 px: ninguna dentro del radio de fusi�n de 28 px.
      for(let i=0;i<321;i++) pickups.push({type:'gem',x:(i%21)*60,y:Math.floor(i/21)*60-9000,v:1,t:0,pull:false,sp:0});
      const before=pickups.length;
      const xpBefore=pickups.reduce((s,p)=>s+(p.type==='gem'?p.v:0),0);
      for(let i=0;i<100;i++) dropGem(5000+i*60,9000,1);
      const afterDispersed=pickups.length;
      const xpAfterDispersed=pickups.reduce((s,p)=>s+(p.type==='gem'?p.v:0),0);
      // 1000 drops m�s dispersos
      for(let i=0;i<1000;i++) dropGem(20000+i*60,12000,2);
      const after1000=pickups.length;
      const xpAfter1000=pickups.reduce((s,p)=>s+(p.type==='gem'?p.v:0),0);
      // Agrupadas: fusionan
      pickups.push({type:'gem',x:30000,y:30000,v:1,t:0,pull:false,sp:0});
      const targetBefore=pickups.length;
      const targetXpBefore=pickups.find(p=>p.x===30000&&p.y===30000).v;
      for(let i=0;i<50;i++) dropGem(30000,30000,2);
      const target = pickups.find(p=>p.x===30000&&p.y===30000);
      return {before,afterDispersed,after1000,addedDispersed:afterDispersed-before,added1000:after1000-before,xpBefore,xpAfterDispersed,xpAfter1000,xpLostDispersed:(xpBefore+100)-xpAfterDispersed,xpLost1000:(xpBefore+100+2000)-xpAfter1000,targetBefore,targetAfter:pickups.length,targetV:target.v,targetXpGained:target.v-targetXpBefore};
    })()`));
    console.log('GEMCAP', JSON.stringify(r));
    expect(r.before).toBe(321);
    // El cap se respeta aunque est�n dispersas
    expect(r.addedDispersed).toBe(0);
    expect(r.afterDispersed).toBe(321);
    expect(r.after1000).toBe(321);
    // No se pierde XP
    expect(r.xpLostDispersed).toBe(0);
    expect(r.xpLost1000).toBe(0);
    // Gemas agrupadas fusionan y conservan valor
    expect(r.targetAfter).toBe(r.targetBefore);
    expect(r.targetXpGained).toBe(100);
    await h.ctx.close(); await browser.close();
  });

  test('Rendimiento con 20.000 gemas en el suelo', async () => {
    const { chromium } = require('@playwright/test');
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await setup(page);
    const r = await page.evaluate(() => window.__deep.run(`(()=>{
      pickups.length=0;
      for(let i=0;i<20000;i++)pickups.push({type:'gem',x:player.x+2000+(i%200)*40,y:player.y+Math.floor(i/200)*40,v:1,t:0,pull:false,sp:0});
      for(let i=0;i<10;i++)__deep.frame(1/60);
      const t=[];for(let i=0;i<60;i++){const a=performance.now();__deep.frame(1/60);t.push(performance.now()-a)}
      return {gems:pickups.length,t:t};
    })()`));
    const s = stats(r.t);
    console.log('GEMPERF', JSON.stringify({ gems: r.gems, avg: +s.avg.toFixed(2), p95: +s.p95.toFixed(2), max: +s.max.toFixed(2) }));
    expect(r.gems).toBeGreaterThanOrEqual(20000); // puede sumarse alguna gema de un enemigo inicial
    expect(s.p95).toBeLessThan(40);
    await h.ctx.close(); await browser.close();
  });

  test('Combate real con armas al máximo y 300 enemigos: dispara y mantiene el cuadro', async () => {
    const { chromium } = require('@playwright/test');
    const browser = await chromium.launch();
    const h = await openDeep(browser);
    const page = h.page;
    await setup(page);
    const r = await page.evaluate(() => window.__deep.run(`(()=>{
      __deep.resetWeapons();for(const id of ['spark','arco','rayo','craneo','dagger'])__deep.maxWeapon(id);
      enemies.length=0;bullets.length=0;particles.length=0;pickups.length=0;eshots.length=0;
      for(let i=0;i<300;i++){const a=rand(0,TAU),d=rand(70,240);const e=makeEnemy('moth',player.x+Math.cos(a)*d,player.y+Math.sin(a)*d);e.hp=e.maxHp=1e9;e.dmg=0;e.sp=0;enemies.push(e)}
      buildGrid();
      for(let i=0;i<60;i++)__deep.frame(1/60);
      const shots=bullets.length;
      const t=[];for(let i=0;i<120;i++){const a=performance.now();__deep.frame(1/60);t.push(performance.now()-a)}
      return {shots,peakBullets:bullets.length,enemies:enemies.length,particles:particles.length,t:t};
    })()`));
    const s = stats(r.t);
    console.log('COMBAT', JSON.stringify({ shots: r.shots, peakBullets: r.peakBullets, enemies: r.enemies, particles: r.particles, avg: +s.avg.toFixed(2), p95: +s.p95.toFixed(2), max: +s.max.toFixed(2) }));
    expect(r.shots).toBeGreaterThan(0);
    expect(r.enemies).toBe(300);
    expect(s.p95).toBeLessThan(40);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });
});
