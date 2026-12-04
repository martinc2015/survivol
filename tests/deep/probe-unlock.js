const { chromium, openProduction } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openProduction(browser);
  const { page } = h;
  const read = () => page.evaluate(() => {
    const m = JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null');
    return m ? { best: m.best, games: m.stats && m.stats.games, ach: m.ach && Object.keys(m.ach), bank: m.bank } : null;
  });
  console.log('boot meta', JSON.stringify(await read()));
  await page.click('#coverPlay');
  await page.waitForSelector('#mapOverlay:not(.hidden)');
  console.log('map before start', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('#mapCards button')].slice(0, 3).map(b => ({ t: b.innerText.split('\n')[0], lock: b.className.includes('lockmap') })))));
  await page.click('#mapNextBtn');
  await page.waitForSelector('#charOverlay:not(.hidden)');
  await page.click('#startCharBtn');
  await page.waitForTimeout(700);
  console.log('meta after start (no finish)', JSON.stringify(await read()));
  // Pausar y salir al menú (abandono sin terminar)
  await page.keyboard.press('p');
  await page.waitForTimeout(250);
  const paused = await page.evaluate(() => !document.getElementById('pauseOverlay').classList.contains('hidden'));
  console.log('paused', paused);
  if (paused) { await page.click('#quitBtn'); await page.waitForTimeout(300); }
  await page.click('#coverPlay');
  await page.waitForSelector('#mapOverlay:not(.hidden)');
  console.log('map after abandon', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('#mapCards button')].slice(0, 3).map(b => ({ t: b.innerText.split('\n')[0], lock: b.className.includes('lockmap') })))));
  console.log('meta final', JSON.stringify(await read()));
  console.log('errors', h.errors);
  await h.ctx.close(); await browser.close();
})();
