const { chromium, openDeep, api } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser); const page = h.page;
  await api(page, 'newRun', 'bosque');
  const r = await page.evaluate(() => window.__deep.run(`(()=>{
    __deep.stopSpawns();__svTest.setInvincible(true);state='paused';
    __deep.resetWeapons();for(const id of ['spark','arco','rayo','craneo','dagger'])__deep.maxWeapon(id);
    enemies.length=0;bullets.length=0;particles.length=0;pickups.length=0;eshots.length=0;
    for(let i=0;i<300;i++){const e=makeEnemy('moth',player.x+rand(-220,220),player.y+rand(-140,140));e.hp=e.maxHp=1e9;e.dmg=0;e.sp=18;enemies.push(e)}
    buildGrid();
    const t0=nearestTargets(8,Math.max(W,H)*.6).length;
    const g0=gear.w.map(w=>w.id+':'+w.cd);
    for(let i=0;i<60;i++)__deep.frame(1/60);
    const shots=bullets.length;
    const g1=gear.w.map(w=>w.id+':'+w.cd);
    const t1=nearestTargets(8,Math.max(W,H)*.6).length;
    return {t0,t1,g0,g1,shots,state,px:player.x,py:player.y,W,H,enemiesFirst:enemies.slice(0,3).map(e=>({x:e.x,y:e.y,dead:!!e.dead,brk:!!e.brk,hp:e.hp}))};
  })()`));
  console.log(JSON.stringify(r, null, 1));
  console.log('errors', h.errors);
  await h.ctx.close(); await browser.close();
})();
