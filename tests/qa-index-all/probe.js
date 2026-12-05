const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:4180';
(async () => {
  const b = await chromium.launch({ headless: true });
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await c.newPage();
  await p.goto(`${BASE}/index-all.html?test=1&deep=1`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__deep);
  for (const id of ['orb', 'espada', 'pico', 'prisma']) {
    const r = await p.evaluate((id) => __deep.run(`selectedMap='bosque';selectedChar='farolera';startGame();player._testInv=true;xpNeed=1e12;xp=0;gear.w.length=0;gear.p.length=0;recalc();addWeapon('${id}');recalc();var sum=0;for(var k=0;k<8;k++){var a=k/8*TAU;var d=makeEnemy('moth',player.x+Math.cos(a)*28,player.y+Math.sin(a)*28);d.hp=d.maxHp=1e12;d.sp=0;d.dmg=0;d.tr='';enemies.push(d);sum+=d.hp}for(var i=0;i<240;i++){update(1/60)};var alive=enemies.filter(function(e){return e.maxHp===1e12});var s2=0;for(var j=0;j<alive.length;j++)s2+=alive[j].hp;({dmg:sum-s2,n:alive.length})`), id);
    console.log(id, r);
  }
  const shop = await p.evaluate(() => {
    __deep.run("hideOverlays();showCover();1");
    document.getElementById('coverShopBtn').click();
    return { tiles: document.querySelectorAll('#shopCards .tile').length, ov: !document.getElementById('shopOverlay').classList.contains('hidden') };
  });
  console.log('shop', shop);
  await b.close();
})();
