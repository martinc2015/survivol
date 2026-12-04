const { chromium } = require('@playwright/test');
(async () => {
  const browser = await chromium.launch();
  for (const opts of [
    { viewport: { width: 320, height: 480 } },
    { viewport: { width: 320, height: 480 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  ]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    await page.goto('http://127.0.0.1:4174/index.html?deep=1&test=1');
    console.log('opts', JSON.stringify(opts), 'fs', await page.evaluate(() => !!document.fullscreenElement));
    try { await page.setViewportSize({ width: 480, height: 320 }); console.log('resize ok', await page.evaluate(() => [innerWidth, innerHeight])); }
    catch (e) { console.log('resize FAIL', e.message.split('\n')[0]); }
    await ctx.close();
  }
  await browser.close();
})();
