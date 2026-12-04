const { chromium, openDeep, deep, api } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser); const page = h.page;
  await api(page, 'newRun', 'bosque');
  await deep(page, `__deep.stopSpawns(); enemies.length=0; __svTest.setInvincible(true); gear.w.length=0; gear.p.length=0; player.face=1; player.ax=1; player.ay=0; recalc();`);
  await deep(page, `addWeapon('orb'); recalc(); const w=gear.w[0]; w.lv=1; w.evo=false; w.p=wparams(w); w.cd=0; stats.crit=0; stats.critMul=1;`);
  await deep(page, `(()=>{ for(let i=0;i<8;i++){ const a=i/8*TAU; const e=makeEnemy('moth', player.x+Math.cos(a)*45, player.y+Math.sin(a)*45); e.hp=e.maxHp=1e9; e.sp=0; e.dmg=0; enemies.push(e);} buildGrid(); })()`);
  await deep(page, `(()=>{ const e=makeEnemy('moth', player.x+26, player.y); e.hp=e.maxHp=1e9; e.sp=0; e.dmg=0; enemies.push(e); buildGrid(); })()`);
  console.log(await deep(page, `JSON.stringify({n:enemies.length, pos:orbPositions(), d:enemies.map(e=>({x:e.x,y:e.y,r:e.r,cd:e.orbCd}))})`));
  console.log(await deep(page, `(()=>{for(let i=0;i<300;i++)weapons(1/60); const dmg=enemies.reduce((s,e)=>s+Math.max(0,e.maxHp-e.hp),0); return {dmg, details:enemies.map(e=>({d:e.maxHp-e.hp,cd:e.orbCd,x:e.x,y:e.y}))}})()`));
  await h.ctx.close(); await browser.close();
})();
