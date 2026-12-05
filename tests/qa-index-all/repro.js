// Reproducción controlada de los 3 bugs confirmados en index-all.html.
// Genera evidencias ANTES de cualquier corrección.
const path = require('path');
const fs = require('fs');
const { chromium, openPage, deep, shot, snap } = require('./lib');

const OUT = path.resolve(__dirname, 'evidencias', 'repro-' + (process.env.REPRO_TAG || 'before') + '.json');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const { ctx, page, logs } = await openPage(browser, null, { settle: 400 });
  const out = { generatedAt: new Date().toISOString(), target: 'index-all.html', bugs: {} };

  // ---------- BUG 1: personajes ----------
  const chars = await page.evaluate(() => {
    const total = __deep.run('CHARS.length');
    const ids = __deep.run('CHARS.map(function(c){return c.id})');
    const unlocked = __deep.run('CHARS.filter(function(c){return !!meta.chars[c.id]}).map(function(c){return c.id})');
    return { total, ids, unlocked };
  });
  await deep(page, "charBack='cover';showCharSelect();selectedChar='farolera';renderCharCards();1");
  await page.waitForTimeout(300);
  const cards = await page.locator('#charCards .crow').count();
  const lockedCards = await page.locator('#charCards .crow.lockmap').count();
  const startStates = {};
  for (const id of chars.ids) {
    startStates[id] = await page.evaluate((id) => {
      __deep.run(`selectedChar=${JSON.stringify(id)};renderCharCards();1`);
      const b = document.getElementById('startCharBtn');
      return { disabled: b.disabled, display: getComputedStyle(b).display };
    }, id);
  }
  const shotChars = await shot(page, 'repro-chars-before');
  out.bugs.chars = { ...chars, cards, lockedCards, startStates, screenshot: shotChars };

  // ---------- BUG 2: límite de enemigos ----------
  await deep(page, "selectedMap='bosque';selectedDiff='normal';selectedChar='farolera';startGame();player._testInv=true;xpNeed=1e12;xp=0;1");
  await page.waitForTimeout(500);
  const cap = {};
  cap.zero = await deep(page, 'enemies.length');
  cap.fill650 = await deep(page, '__deep.capEnemies(650)');
  await deep(page, 'spawnFinal();1');
  cap.afterFinal = await deep(page, 'enemies.length');
  const shotFinal = await shot(page, 'repro-cap-final-before');
  await deep(page, '__deep.clearEnemies();__deep.capEnemies(650);spawnMini();1');
  cap.afterMini = await deep(page, 'enemies.length');
  const shotMini = await shot(page, 'repro-cap-mini-before');
  await deep(page, '__deep.clearEnemies();__deep.capEnemies(650);quietRing("moth",100);1');
  cap.afterQuiet = await deep(page, 'enemies.length');
  await deep(page, '__deep.clearEnemies();__deep.capEnemies(650);ringEvent("moth",100);1');
  cap.afterRing = await deep(page, 'enemies.length');
  // Invocación del jefe final con el campo lleno
  await deep(page, '__deep.clearEnemies();__deep.capEnemies(650);spawnFinal();finalBoss.sumT=0;1');
  await deep(page, 'update(1/60);1');
  cap.afterFinalSummon = await deep(page, 'enemies.length');
  const shotCap = await shot(page, 'repro-cap-before');
  out.bugs.cap = { ...cap, maxEn: await deep(page, 'MAX_EN'), screenshots: [shotFinal, shotMini, shotCap] };

  // ---------- BUG 3: portada ES/EN ----------
  await deep(page, "setLang('es');hideOverlays();showCover();1");
  await page.waitForTimeout(350);
  const coverEs = await page.evaluate(async () => {
    const b = document.getElementById('coverPlay');
    const url = getComputedStyle(b).backgroundImage.replace(/^url\(["']?/, '').replace(/["']?\)$/, '');
    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res({ ok: true, w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res({ ok: false }); i.src = url; });
    return { lang: window.__deep.run('LANG'), bg: getComputedStyle(b).backgroundImage, url, img };
  });
  const shotEs = await shot(page, 'repro-cover-es-before');
  await deep(page, "setLang('en');hideOverlays();showCover();1");
  await page.waitForTimeout(500);
  const coverEn = await page.evaluate(async () => {
    const b = document.getElementById('coverPlay');
    const url = getComputedStyle(b).backgroundImage.replace(/^url\(["']?/, '').replace(/["']?\)$/, '');
    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res({ ok: true, w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res({ ok: false }); i.src = url; });
    return { lang: window.__deep.run('LANG'), bg: getComputedStyle(b).backgroundImage, url, img };
  });
  const shotEn = await shot(page, 'repro-cover-en-before');
  out.bugs.cover = { es: { ...coverEs, screenshot: shotEs }, en: { ...coverEn, screenshot: shotEn } };

  // ---------- Errores ----------
  out.errors = { pageerror: logs.pageerror, console: logs.console, requestfailed: logs.requestfailed };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await ctx.close();
  await browser.close();
})();
