const { chromium, openProduction } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openProduction(browser);
  const page = h.page;
  const st = (tag) => page.evaluate((tag) => ({
    tag,
    fs: !!document.fullscreenElement,
    audio: document.querySelectorAll('audio').length,
    srcs: [...document.querySelectorAll('audio')].map(a => a.getAttribute('src')),
    res: performance.getEntriesByType('resource').map(r => r.name).filter(n => /music[12]\.mp3/.test(n)).map(n => n.split('/').pop()),
    ov: [...document.querySelectorAll('.overlay')].filter(o => !o.classList.contains('hidden')).map(o => o.id),
    vis: document.visibilityState,
    ua: navigator.userActivation ? { active: navigator.userActivation.isActive, has: navigator.userActivation.hasBeenActive } : null,
  }), tag);
  console.log(JSON.stringify(await st('boot')));
  await page.click('#coverPlay');
  await page.waitForSelector('#mapOverlay:not(.hidden)');
  await page.waitForTimeout(800);
  console.log(JSON.stringify(await st('map-open')));
  await page.click('#mapNextBtn');
  await page.waitForSelector('#charOverlay:not(.hidden)');
  await page.click('#startCharBtn');
  await page.waitForTimeout(1200);
  console.log(JSON.stringify(await st('playing')));
  await page.keyboard.press('p');
  await page.waitForTimeout(300);
  await page.click('#quitBtn');
  await page.waitForTimeout(500);
  console.log(JSON.stringify(await st('quit')));
  await page.click('#coverPlay');
  await page.waitForSelector('#mapOverlay:not(.hidden)');
  await page.waitForTimeout(1200);
  console.log(JSON.stringify(await st('map-open-2')));
  await page.locator('#mapCards .mrow').nth(1).click();
  await page.waitForTimeout(500);
  console.log(JSON.stringify(await st('desierto-selected')));
  await page.click('#mapNextBtn');
  await page.waitForSelector('#charOverlay:not(.hidden)');
  await page.click('#startCharBtn');
  await page.waitForTimeout(1500);
  console.log(JSON.stringify(await st('desierto-playing')));
  console.log('errors', h.errors);
  await h.ctx.close(); await browser.close();
})();
