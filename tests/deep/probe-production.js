const { chromium, openProduction } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openProduction(browser);
  const { page } = h;
  const t0 = Date.now();
  await page.click('#coverPlay');
  await page.waitForSelector('#mapOverlay:not(.hidden)');
  const locked = await page.evaluate(() => [...document.querySelectorAll('#mapCards button')].map(b => ({ txt: b.innerText.replace(/\s+/g, ' ').trim(), lock: b.className.includes('lockmap'), cls: b.className })));
  console.log('MAPS', JSON.stringify(locked));
  await page.click('#mapNextBtn');
  await page.waitForSelector('#charOverlay:not(.hidden)');
  const chars = await page.evaluate(() => [...document.querySelectorAll('#charCards button')].map(b => b.innerText.replace(/\s+/g, ' ').trim()).slice(0, 5));
  console.log('CHARS', JSON.stringify(chars));
  await page.click('#startCharBtn');
  await page.waitForTimeout(500);
  console.log('overlays after start', await page.evaluate(() => [...document.querySelectorAll('.overlay')].filter(o => !o.classList.contains('hidden')).map(o => o.id)));
  try {
    await page.waitForSelector('#endOverlay:not(.hidden)', { timeout: 90000 });
    console.log('END after', (Date.now() - t0) / 1000, 's');
  } catch (e) {
    console.log('NO END after 90s');
    console.log('lp hidden?', await page.evaluate(() => document.getElementById('lvlOverlay') && !document.getElementById('lvlOverlay').classList.contains('hidden')));
  }
  const meta = await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('sombras-meta-v1') || '{}'); return { best: m.best, games: m.stats && m.stats.games, bank: m.bank }; });
  console.log('META', JSON.stringify(meta));
  console.log('errors', h.errors);
  await h.ctx.close(); await browser.close();
})();
