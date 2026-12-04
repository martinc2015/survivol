const { openDeep, deep, api, dummy, damageOf, snap, chromium } = require('./helpers');

(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser);
  const { page, ctx } = h;
  await api(page, 'newRun', 'bosque');
  await deep(page, '__deep.stopSpawns(); enemies.length=0; __svTest.setInvincible(true);');
  await page.waitForTimeout(100);
  console.log('snap', JSON.stringify(await snap(page)));
  await deep(page, 'gear.w.length=0;gear.p.length=0;recalc();');
  console.log('weapon', await deep(page, 'addWeapon("spark");recalc();gear.w[0].id'), await deep(page, 'JSON.stringify(gear.w[0].p)'));
  await dummy(page, { dx: 40 });
  await deep(page, 'gear.w[0].a=0');
  await page.waitForTimeout(2000);
  console.log('dmg', await damageOf(page), 'bullets', await deep(page, 'bullets.length'));
  await deep(page, 'window.__dummy.hp=window.__dummy.maxHp=1e9; gear.w[0].a=0');
  const before = await damageOf(page);
  await deep(page, 'for(let i=0;i<60;i++) frame(1/60)');
  const after = await damageOf(page);
  console.log('manual dmg', after, 'before', before);
  console.log('errors', h.errors);
  await ctx.close();
  await browser.close();
})();
