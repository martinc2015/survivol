// 08 — Responsive real con viewport, touch y DPR. Comprueba lienzo, menús, scroll y escala móvil.
const { test, expect } = require('@playwright/test');
const { chromium, openDeep, snap } = require('./helpers');

const CASES = [
  { width: 320, height: 480, touch: true, label: '320x480' },
  { width: 375, height: 667, touch: true, label: '375x667' },
  { width: 768, height: 1024, touch: true, label: '768x1024' },
  { width: 1280, height: 720, touch: false, label: '1280x720' },
];

for (const c of CASES) {
  test(`Responsive ${c.label}: lienzo, portada, menús y escala táctil`, async () => {
    const browser = await chromium.launch();
    const h = await openDeep(browser, { viewport: { width: c.width, height: c.height }, hasTouch: c.touch, isMobile: c.touch, deviceScaleFactor: c.touch ? 2 : 1 });
    const page = h.page;
    const boot = await page.evaluate(() => {
      const cv = document.getElementById('game'), r = cv.getBoundingClientRect();
      const b = document.getElementById('coverPlay'), q = b.getBoundingClientRect();
      return {
        inner: [innerWidth, innerHeight],
        docScroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
        bodyScroll: [document.body.scrollWidth, document.body.scrollHeight],
        canvasRect: [r.left, r.top, r.width, r.height],
        canvasBitmap: [cv.width, cv.height],
        cover: [q.left, q.top, q.width, q.height],
        mobVis: window.__deep.run('mobVis()'),
        coarse: window.__svTest.coarse,
        ov: window.__svTest.overlays,
      };
    });
    console.log(`BOOT ${c.label}`, JSON.stringify(boot));
    expect(boot.inner).toEqual([c.width, c.height]);
    expect(boot.canvasRect[0]).toBe(0);
    expect(boot.canvasRect[1]).toBe(0);
    expect(Math.abs(boot.canvasRect[2] - c.width)).toBeLessThan(1.5);
    expect(Math.abs(boot.canvasRect[3] - c.height)).toBeLessThan(1.5);
    expect(boot.docScroll[0]).toBeLessThanOrEqual(c.width);
    expect(boot.bodyScroll[0]).toBeLessThanOrEqual(c.width);
    expect(boot.mobVis).toBe(c.width <= 760 ? 1.5 : 1);
    expect(boot.coarse).toBe(c.touch);
    expect(boot.cover[2]).toBeGreaterThan(0);
    expect(boot.cover[3]).toBeGreaterThan(40);
    expect(boot.cover[1]).toBeGreaterThanOrEqual(0);
    expect(boot.cover[1] + boot.cover[3]).toBeLessThanOrEqual(c.height + 1);

    // Portada -> mapas
    await page.click('#coverPlay');
    await page.waitForSelector('#mapOverlay:not(.hidden)');
    const map = await page.evaluate(() => {
      const ov = document.getElementById('mapOverlay'), r = ov.getBoundingClientRect();
      const n = document.getElementById('mapNextBtn'), q = n.getBoundingClientRect();
      const pageEl = ov.querySelector('.page'), pr = pageEl.getBoundingClientRect();
      return { ov: [r.left, r.top, r.width, r.height], next: [q.left, q.top, q.width, q.height], page: [pr.left, pr.top, pr.width, pr.height], scrollW: ov.scrollWidth, clientW: ov.clientWidth };
    });
    console.log(`MAP ${c.label}`, JSON.stringify(map));
    expect(map.ov[0]).toBe(0);
    expect(Math.abs(map.ov[2] - c.width)).toBeLessThan(1.5);
    expect(map.scrollW).toBeLessThanOrEqual(map.clientW + 1);
    // El botón debe ser alcanzable desplazando el overlay y tener tamaño táctil suficiente.
    await page.locator('#mapNextBtn').scrollIntoViewIfNeeded();
    const nextVisible = await page.locator('#mapNextBtn').isVisible();
    expect(nextVisible).toBe(true);
    expect(map.next[3]).toBeGreaterThanOrEqual(34);
    await page.click('#mapNextBtn');
    await page.waitForSelector('#charOverlay:not(.hidden)');
    await page.locator('#startCharBtn').scrollIntoViewIfNeeded();
    const startBox = await page.locator('#startCharBtn').boundingBox();
    console.log(`CHAR ${c.label}`, JSON.stringify(startBox));
    expect(startBox.height).toBeGreaterThanOrEqual(34);
    await page.click('#startCharBtn');
    await page.waitForFunction(() => window.__svTest.state === 'playing', null, { timeout: 8000 });
    const play = await page.evaluate(() => {
      const cv = document.getElementById('game'), r = cv.getBoundingClientRect();
      return { state: window.__svTest.state, rect: [r.left, r.top, r.width, r.height], docScroll: document.documentElement.scrollWidth, inner: innerWidth, fpsHud: getComputedStyle(document.getElementById('fpsHud')).display };
    });
    console.log(`PLAY ${c.label}`, JSON.stringify(play));
    expect(play.state).toBe('playing');
    expect(play.docScroll).toBeLessThanOrEqual(play.inner);
    expect(Math.abs(play.rect[2] - c.width)).toBeLessThan(1.5);
    expect(play.fpsHud).toBe('none');

    // El juego pide pantalla completa al empezar; hay que salir para poder redimensionar la ventana.
    await page.evaluate(async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) { } });
    await page.waitForTimeout(300);
    if (await page.evaluate(() => !!document.fullscreenElement)) await page.keyboard.press('f');
    await page.waitForTimeout(250);
    // Rotación/cambio de tamaño: el lienzo debe seguir cubriendo el viewport.
    await page.setViewportSize({ width: c.width === 320 ? 480 : 320, height: c.width === 320 ? 320 : 480 });
    await page.waitForTimeout(350);
    const resized = await page.evaluate(() => {
      const cv = document.getElementById('game'), r = cv.getBoundingClientRect();
      return { inner: [innerWidth, innerHeight], rect: [r.width, r.height], scroll: document.documentElement.scrollWidth };
    });
    console.log(`RESIZE ${c.label}`, JSON.stringify(resized));
    expect(Math.abs(resized.rect[0] - resized.inner[0])).toBeLessThan(1.5);
    expect(Math.abs(resized.rect[1] - resized.inner[1])).toBeLessThan(1.5);
    expect(resized.scroll).toBeLessThanOrEqual(resized.inner[0]);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });
}
