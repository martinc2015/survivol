const { chromium, openDeep, deep, api } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser); const page = h.page;
  for (const n of [100, 250, 400, 650]) {
    await api(page, 'newRun', 'bosque');
    const r = await page.evaluate((n) => window.__deep.run(`(()=>{
      __deep.stopSpawns(); __svTest.setInvincible(true);
      enemies.length=0; bullets.length=0; pickups.length=0; particles.length=0; eshots.length=0;
      events=[]; spawnAcc=0; pendLv=0; pendChest=0; winT=0;
      for(let i=0;i<${n};i++){ const e=makeEnemy('moth', player.x+rand(-260,260), player.y+rand(-160,160)); e.hp=e.maxHp=1e9; e.dmg=0; e.sp=25; e.tr=''; enemies.push(e); }
      for(let i=0;i<700;i++) addP(player.x+rand(-100,100),player.y+rand(-100,100),rand(-10,10),rand(-10,10),10,'#fff',0,1);
      buildGrid();
      for(let i=0;i<15;i++) __deep.frame(1/60);
      const t=[];
      for(let i=0;i<90;i++){ const a=performance.now(); __deep.frame(1/60); t.push(performance.now()-a); }
      t.sort((a,b)=>a-b);
      return {n:${n},avg:t.reduce((s,v)=>s+v,0)/t.length,p50:t[45],p95:t[Math.floor(t.length*.95)],max:t[t.length-1],enemies:enemies.length,bullets:bullets.length,particles:particles.length};
    })()`), n);
    console.log(JSON.stringify(r));
  }
  console.log('errors', h.errors);
  await h.ctx.close(); await browser.close();
})();
