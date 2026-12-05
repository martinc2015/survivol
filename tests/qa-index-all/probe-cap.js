const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:4180';
(async () => {
  const b = await chromium.launch({ headless: true });
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await c.newPage();
  await p.goto(`${BASE}/index-all.html?test=1&deep=1`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__deep);
  const out = await p.evaluate(() => {
    __deep.run("selectedMap='bosque';selectedDiff='normal';selectedChar='farolera';startGame();player._testInv=true;xpNeed=1e12;xp=0;1");
    const res = {};
    res.fill = __deep.capEnemies(650);
    __deep.run('spawnFinal();1');
    res.afterFinal = __deep.run('enemies.length');
    res.fill2 = __deep.capEnemies(650);
    __deep.run('spawnMini();1');
    res.afterMini = __deep.run('enemies.length');
    res.fill3 = __deep.capEnemies(650);
    __deep.run("quietRing('moth',100);1");
    res.afterQuietRing = __deep.run('enemies.length');
    res.fill4 = __deep.capEnemies(650);
    __deep.run("ringEvent('moth',100);1");
    res.afterRingEvent = __deep.run('enemies.length');
    return res;
  });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})();
