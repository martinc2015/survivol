const { chromium, openDeep, deep, api } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser); const page = h.page;
  await api(page, 'newRun', 'bosque');
  for (const n of [0, 320, 2000, 20000]) {
    const r = await page.evaluate((n) => window.__deep.run(`(()=>{
      __deep.stopSpawns(); __svTest.setInvincible(true);
      enemies.length=0; particles.length=0; bullets.length=0; events=[]; spawnAcc=0; pendLv=0; pendChest=0;
      pickups.length=0;
      for(let i=0;i<${n};i++) pickups.push({type:'gem',x:player.x+2000+(i%200)*40,y:player.y+Math.floor(i/200)*40,v:1,t:0,pull:false,sp:0});
      for(let i=0;i<10;i++) __deep.frame(1/60);
      const t=[];for(let i=0;i<60;i++){const a=performance.now();__deep.frame(1/60);t.push(performance.now()-a)}
      t.sort((a,b)=>a-b);
      return {n:${n},avg:t.reduce((s,v)=>s+v,0)/t.length,p95:t[Math.floor(t.length*.95)],max:t[t.length-1],heap:performance.memory?performance.memory.usedJSHeapSize:null};
    })()`), n);
    console.log(JSON.stringify(r));
  }
  await h.ctx.close(); await browser.close();
})();
