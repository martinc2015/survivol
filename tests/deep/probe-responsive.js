const { chromium, openDeep } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  for (const vp of [{ width: 320, height: 480 }, { width: 375, height: 667 }, { width: 768, height: 1024 }, { width: 1280, height: 720 }]) {
    const h = await openDeep(browser, { viewport: vp });
    const { page } = h;
    const boot = await page.evaluate(() => {
      const c = document.getElementById('game'), r = c.getBoundingClientRect();
      return {
        inner: [innerWidth, innerHeight], dpr: devicePixelRatio,
        canvas: { w: c.width, h: c.height, rect: [r.left, r.top, r.width, r.height] },
        scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
        mobVis: window.__deep.run('mobVis()'), coarse: window.__svTest.coarse,
        coverPlay: (() => { const b = document.getElementById('coverPlay'), q = b.getBoundingClientRect(); return [q.left, q.top, q.width, q.height] })(),
        ov: window.__svTest.overlays,
      };
    });
    console.log(JSON.stringify({ vp, boot }));
    await page.click('#coverPlay');
    await page.waitForSelector('#mapOverlay:not(.hidden)');
    const map = await page.evaluate(() => {
      const o = document.getElementById('mapOverlay'), r = o.getBoundingClientRect();
      const n = document.getElementById('mapNextBtn'), q = n.getBoundingClientRect();
      return { panel: [r.left, r.top, r.width, r.height], next: [q.left, q.top, q.width, q.height], scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight], inner: [innerWidth, innerHeight] };
    });
    console.log(JSON.stringify({ vp, map }));
    console.log('errors', h.errors);
    await h.ctx.close();
  }
  await browser.close();
})();
