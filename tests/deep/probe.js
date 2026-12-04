const { chromium } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror:' + String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console:' + m.text()); });
  await page.goto('http://127.0.0.1:4174/index.html?deep=1&test=1', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__deep && window.__svTest);
  const info = await page.evaluate(() => window.__deep.run(`({
    maps: MAPS.map(m => ({ id: m.id, bossT: m.bossT, group: m.group || 'base' })),
    diffs: DIFFS.map(d => d.id),
    chars: CHARS.map(c => ({ id: c.id, price: c.price || 0, unlockMap: c.unlockMap || null })),
    weapons: Object.keys(WDEF),
    passives: Object.keys(PDEF),
    evolutions: Object.entries(WDEF).filter(([, w]) => w.evo).map(([id, w]) => ({ id, need: w.evo.need, name: w.evo.name })),
    finals: Object.keys(FINALS),
    kinds: Object.keys(KIND).length,
    kindNames: Object.keys(KIND),
    metaKeys: Object.keys(meta),
    bank: meta.bank,
    maxEn: MAX_EN,
    duration: DURATION,
    maxW: MAXW, maxP: MAXP, wmax: WMAX,
    skills: Object.keys(SKILLS),
    shop: SHOP.map(s => s.id),
    relics: typeof RELICS !== 'undefined' ? RELICS.map(r => r.id) : null,
    testApi: Object.keys(window.__svTest),
  })`));
  console.log(JSON.stringify(info, null, 2));
  console.log('ERRORS', errs);
  await browser.close();
})();
