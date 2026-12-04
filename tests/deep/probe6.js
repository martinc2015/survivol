const { chromium, openDeep, deep, api } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser); const page = h.page;
  await api(page, 'newRun', 'bosque');
  await deep(page, `__deep.stopSpawns(); enemies.length=0; __svTest.setInvincible(true); gear.w.length=0; gear.p.length=0; player.face=1; player.ax=1; player.ay=0; recalc(); addWeapon('prisma'); recalc(); const w=gear.w[0]; w.lv=1; w.p=wparams(w); w.cd=0; stats.crit=0; stats.critMul=1;`);
  await deep(page, `(()=>{ for(let i=0;i<8;i++){ const a=i/8*TAU; const e=makeEnemy('moth', player.x+Math.cos(a)*45, player.y+Math.sin(a)*45); e.hp=e.maxHp=1e9; e.sp=0; e.dmg=0; enemies.push(e);} buildGrid(); })()`);
  await deep(page, `(()=>{ const e=makeEnemy('moth', player.x+26, player.y); e.hp=e.maxHp=1e9; e.sp=0; e.dmg=0; enemies.push(e); buildGrid(); })()`);
  console.log(await deep(page, `(()=>{for(let i=0;i<300;i++)weapons(1/60); return {b:bullets.length, dmg:enemies.reduce((s,e)=>s+Math.max(0,e.maxHp-e.hp),0), brk:brks.filter(b=>b.hp<b.maxHp).length, details:enemies.map(e=>e.maxHp-e.hp)}})()`));
  await deep(page, `__deep.clearEnemies(); gear.w.length=0; recalc(); addWeapon('prisma'); recalc(); gear.w[0].cd=0; stats.crit=0;`);
  await deep(page, `(()=>{const e=makeEnemy('moth',player.x+10,player.y);e.hp=e.maxHp=1e9;e.sp=0;e.dmg=0;enemies.push(e);buildGrid()})()`);
  console.log('close', await deep(page, `(()=>{for(let i=0;i<300;i++)weapons(1/60); return {dmg:enemies.reduce((s,e)=>s+Math.max(0,e.maxHp-e.hp),0),b:bullets.length}})()`));
  await h.ctx.close(); await browser.close();
})();
