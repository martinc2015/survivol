const { chromium, openDeep, api } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser); const page = h.page;
  await api(page, 'newRun', 'bosque');
  const r = await page.evaluate(() => window.__deep.run(`(()=>{
    __deep.stopSpawns();__svTest.setInvincible(true);state='paused';
    __deep.resetWeapons();const added=[];
    for(const id of ['spark','arco','rayo','craneo','dagger']){try{const w=__deep.maxWeapon(id);added.push([w.id,w.lv,w.evo,JSON.stringify(w.p)])}catch(e){added.push(['ERR '+id,String(e)])}}
    enemies.length=0;for(let i=0;i<10;i++){const e=makeEnemy('moth',player.x+40+i*5,player.y);e.hp=e.maxHp=1e9;e.dmg=0;e.sp=0;enemies.push(e)}
    buildGrid();
    const before={bullets:bullets.length,gear:gear.w.map(w=>[w.id,w.cd,w.p&&w.p.cd]),targets:nearestTargets(4,Math.max(W,H)*.6).length,W,H};
    for(let i=0;i<120;i++)__deep.frame(1/60);
    return {added,before,after:{bullets:bullets.length,bolts:bolts.length,strikes:strikes.length,rings:rings.length,state,gear:gear.w.map(w=>[w.id,w.cd,w.p&&w.p.cd])}};
  })()`));
  console.log(JSON.stringify(r, null, 1));
  console.log('errors', h.errors);
  await h.ctx.close(); await browser.close();
})();
