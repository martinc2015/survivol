const { chromium, openDeep, deep, api } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser); const page = h.page;
  await api(page, 'newRun', 'bosque');
  await deep(page, `__deep.stopSpawns(); enemies.length=0; __svTest.setInvincible(true); gear.w.length=0; gear.p.length=0; player.face=1; player.ax=1; player.ay=0; recalc(); addWeapon('orb'); recalc(); gear.w[0].cd=0; stats.crit=0; stats.critMul=1;`);
  await deep(page, `(()=>{const e=makeEnemy('moth',player.x+26,player.y); e.hp=e.maxHp=1e9;e.sp=0;e.dmg=0;enemies.push(e);buildGrid()})()`);
  console.log(await deep(page, `JSON.stringify({w:gear.w, pos:orbPositions(), n:enemies.length, r:enemies[0].r, statarea:stats.area})`));
  console.log(await deep(page, `(()=>{const hp0=enemies[0].hp; for(let i=0;i<10;i++)weapons(1/60); return {hp0,hp:enemies[0].hp, orbCd:enemies[0].orbCd, a:gear.w[0].a}})()`));
  await h.ctx.close(); await browser.close();
})();
