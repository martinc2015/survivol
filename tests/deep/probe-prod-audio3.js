const { chromium } = require('@playwright/test');
const { BASE } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => {
    try { localStorage.clear(); } catch (e) { }
    window.__audioLog = [];
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      const Orig = AC;
      window.AudioContext = function (...a) {
        const c = new Orig(...a);
        window.__ac = c;
        window.__audioLog.push({ ev: 'ac', state: c.state });
        return c;
      };
      window.AudioContext.prototype = Orig.prototype;
    }
    const OA = window.Audio;
    window.Audio = function (...a) {
      const el = new OA(...a);
      window.__audioLog.push({ ev: 'newAudio', src: a[0] || null });
      return el;
    };
    window.Audio.prototype = OA.prototype;
    const pl = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.__audioLog.push({ ev: 'play', src: this.getAttribute('src'), paused: this.paused });
      const p = pl.call(this);
      if (p && p.catch) p.catch(e => window.__audioLog.push({ ev: 'playerr', src: this.getAttribute('src'), err: String(e) }));
      return p;
    };
    const pa = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.pause = function () {
      window.__audioLog.push({ ev: 'pause', src: this.getAttribute('src') });
      return pa.call(this);
    };
  });
  const page = await ctx.newPage();
  const reqs = [];
  page.on('request', r => { if (/music[12]\.mp3/.test(r.url())) reqs.push(r.url().split('/').pop()); });
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  const st = async (tag) => ({ tag, ac: await page.evaluate(() => window.__ac ? window.__ac.state : null), log: await page.evaluate(() => window.__audioLog.slice(-8)), reqs: reqs.slice(), fs: await page.evaluate(() => !!document.fullscreenElement), sel: await page.evaluate(() => [...document.querySelectorAll('#mapCards .mrow')].findIndex(b => b.classList.contains('sel'))) });
  console.log(JSON.stringify(await st('boot')));
  await page.click('#coverPlay'); await page.waitForSelector('#mapOverlay:not(.hidden)'); await page.waitForTimeout(900);
  console.log(JSON.stringify(await st('map1')));
  await page.click('#mapNextBtn'); await page.waitForSelector('#charOverlay:not(.hidden)'); await page.click('#startCharBtn'); await page.waitForTimeout(1200);
  console.log(JSON.stringify(await st('playing1')));
  await page.keyboard.press('p'); await page.waitForTimeout(300); await page.click('#quitBtn'); await page.waitForTimeout(500);
  console.log(JSON.stringify(await st('quit')));
  await page.click('#coverPlay'); await page.waitForSelector('#mapOverlay:not(.hidden)'); await page.waitForTimeout(800);
  console.log(JSON.stringify(await st('map2')));
  await page.locator('#mapCards .mrow').nth(1).click(); await page.waitForTimeout(700);
  console.log(JSON.stringify(await st('selected')));
  await page.click('#mapNextBtn'); await page.waitForSelector('#charOverlay:not(.hidden)'); await page.click('#startCharBtn'); await page.waitForTimeout(1500);
  console.log(JSON.stringify(await st('playing2')));
  console.log('full log', JSON.stringify(await page.evaluate(() => window.__audioLog)));
  await ctx.close(); await browser.close();
})();
