const { chromium, openDeep, deep, api } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser); const page = h.page;
  await api(page, 'newRun', 'bosque');
  const r = await page.evaluate(() => window.__deep.run(`(()=>{
    __deep.stopSpawns(); __svTest.setInvincible(true);
    pickups.length=0;
    // 321 gemas dispersas: ninguna a menos de 28 px de otra.
    for(let i=0;i<321;i++) pickups.push({type:'gem',x:(i%21)*60,y:Math.floor(i/21)*60-9000,v:1,t:0,pull:false,sp:0});
    const before=pickups.length;
    // 100 drops en posiciones sin gema cercana
    for(let i=0;i<100;i++) dropGem(5000+i*60, 9000, 1);
    const afterDispersed=pickups.length;
    // Ahora 50 drops exactamente sobre una gema existente -> debe fusionar
    const target={x:20000,y:20000};
    pickups.push({type:'gem',x:target.x,y:target.y,v:1,t:0,pull:false,sp:0});
    const n0=pickups.length;
    for(let i=0;i<50;i++) dropGem(target.x,target.y,2);
    const n1=pickups.length;
    return {before,afterDispersed,dispersedAdded:afterDispersed-before,targetBefore:n0,targetAfter:n1,mergedAdded:n1-n0,cap:320};
  })()`));
  console.log(JSON.stringify(r, null, 2));
  await h.ctx.close(); await browser.close();
})();
