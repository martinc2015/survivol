const { chromium, openDeep, api } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser); const page = h.page;
  await api(page, 'newRun', 'bosque');
  const r = await page.evaluate(() => window.__deep.run(`(()=>{
    __deep.stopSpawns();__svTest.setInvincible(true);state='paused';
    enemies.length=0;bullets.length=0;particles.length=0;pickups.length=0;eshots.length=0;
    for(let i=0;i<300;i++){const e=makeEnemy('b_colmena',player.x+rand(-300,300),player.y+rand(-200,200));e.hp=e.maxHp=10;enemies.push(e)}
    buildGrid();
    for(const e of enemies.slice())damageEnemy(e,1e6,0,0);
    const afterDeath=enemies.length;
    buildGrid();
    for(let i=0;i<20;i++)__deep.frame(1/60);
    const t=[];for(let i=0;i<60;i++){const a=performance.now();__deep.frame(1/60);t.push(performance.now()-a)}
    t.sort((a,b)=>a-b);
    return {afterDeath,afterFrames:enemies.length,MAX_EN,avg:t.reduce((s,v)=>s+v,0)/t.length,p95:t[Math.floor(t.length*.95)],max:t[t.length-1]};
  })()`));
  console.log(JSON.stringify(r));
  console.log('errors', h.errors);
  await h.ctx.close(); await browser.close();
})();
