const { openDeep, deep, api, dummy, damageOf, snap, chromium } = require('./helpers');

(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser);
  const { page, ctx } = h;
  await api(page, 'newRun', 'bosque');
  await deep(page, '__deep.stopSpawns(); enemies.length=0; __svTest.setInvincible(true); gear.w.length=0; gear.p.length=0; recalc();');
  await deep(page, 'addWeapon("spark"); recalc(); gear.w[0].cd=0; stats.crit=0; stats.critMul=1;');
  await dummy(page, { dx: 40 });
  await deep(page, 'buildGrid()');
  const before = await damageOf(page);
  await deep(page, 'for(let i=0;i<180;i++) weapons(1/60)');
  const after = await damageOf(page);
  console.log('sim dmg', after - before, 'bullets', await deep(page, 'bullets.length'));

  // hoz (slow)
  await deep(page, 'enemies.length=0; window.__dummy=null; gear.w.length=0; recalc(); addWeapon("hoz"); recalc(); gear.w[0].cd=0; stats.crit=0; stats.critMul=1;');
  await dummy(page, { dx: 40, hp: 1e9 });
  await deep(page, 'buildGrid()');
  const b2 = await damageOf(page);
  await deep(page, 'for(let i=0;i<180;i++) weapons(1/60)');
  console.log('hoz dmg', (await damageOf(page)) - b2);
  console.log('errors', h.errors);
  await ctx.close();
  await browser.close();
})();
