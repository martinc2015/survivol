// 10 — Producción: index.html SIN parámetros ni ganchos. Flujo real de menús, guardado,
// desbloqueo del segundo mapa y música. No usa __svTest/__deep.
const { test, expect } = require('@playwright/test');
const { chromium, openProduction } = require('./helpers');

async function readMeta(page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('sombras-meta-v1');
    const test = localStorage.getItem('sombras-meta-TEST');
    const m = raw ? JSON.parse(raw) : null;
    return { raw: !!raw, test, best: m && m.best, games: m && m.stats && m.stats.games, bank: m && m.bank, ach: m && m.ach };
  });
}

async function toMap(page) {
  if (await page.locator('#coverOverlay').isVisible()) await page.click('#coverPlay');
  await page.waitForSelector('#mapOverlay:not(.hidden)');
}
async function toChar(page) {
  await page.click('#mapNextBtn');
  await page.waitForSelector('#charOverlay:not(.hidden)');
}

test.describe('Producción (sin hooks)', () => {
  test('Portada limpia: título de producción, sin badge TEST y mapa 2 bloqueado', async () => {
    const browser = await chromium.launch();
    const h = await openProduction(browser);
    const page = h.page;
    const boot = await page.evaluate(() => ({
      title: document.title,
      body: document.body.innerText,
      metaKey: (() => { try { return Object.keys(localStorage) } catch (e) { return [] } })(),
      cover: !!document.getElementById('coverOverlay') && !document.getElementById('coverOverlay').classList.contains('hidden'),
    }));
    console.log('PROD-BOOT', JSON.stringify({ title: boot.title, cover: boot.cover, hasTestBadge: /MODO TEST/.test(boot.body), keys: boot.metaKey }));
    expect(boot.title.startsWith('[TEST]')).toBe(false);
    expect(/MODO TEST/.test(boot.body)).toBe(false);
    expect(boot.cover).toBe(true);
    await page.click('#coverPlay');
    await page.waitForSelector('#mapOverlay:not(.hidden)');
    const maps = await page.evaluate(() => [...document.querySelectorAll('#mapCards .mrow')].map(b => ({ name: b.querySelector('.cnm').textContent.trim(), lock: b.classList.contains('lockmap') })));
    console.log('PROD-MAPS', JSON.stringify(maps.slice(0, 4)));
    expect(maps[0]).toEqual({ name: 'Bosque Oscuro', lock: false });
    expect(maps[1].lock).toBe(true);
    expect(maps[2].lock).toBe(true);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('Partida real desde la UI: iniciar NO registra partida de 0 s; abandonar con gameplay real s� la registra', async () => {
    const browser = await chromium.launch();
    const h = await openProduction(browser);
    const page = h.page;
    await toMap(page);
    await toChar(page);
    await page.click('#startCharBtn');
    await page.waitForTimeout(1200);
    const overlays = await page.evaluate(() => [...document.querySelectorAll('.overlay')].filter(o => !o.classList.contains('hidden')).map(o => o.id));
    const meta = await readMeta(page);
    console.log('PROD-START', JSON.stringify({ overlays, meta }));
    expect(overlays).toEqual([]);
    // No debe registrarse partida fantasma al pulsar JUGAR
    expect(meta.games || 0).toBe(0);
    expect((meta.best && meta.best.bosque) || 0).toBe(0);
    // Abandonar tras gameplay real: debe registrar una sola vez
    await page.keyboard.press('p');
    await page.waitForTimeout(250);
    await page.click('#quitBtn');
    await page.waitForTimeout(300);
    const meta2 = await readMeta(page);
    console.log('PROD-QUIT', JSON.stringify(meta2));
    expect(meta2.games).toBe(1);
    expect((meta2.best && meta2.best.bosque) || 0).toBeGreaterThanOrEqual(1);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('Desbloqueo del mapa 2 y persistencia tras recargar; música2 al elegir Desierto', async () => {
    const browser = await chromium.launch();
    const h = await openProduction(browser);
    const page = h.page;
    await toMap(page);
    await toChar(page);
    await page.click('#startCharBtn');
    await page.waitForTimeout(1500);
    await page.keyboard.press('p');
    await page.waitForTimeout(200);
    expect(await page.locator('#pauseOverlay').isVisible()).toBe(true);
    await page.click('#quitBtn');
    await page.waitForTimeout(300);
    expect(await page.locator('#coverOverlay').isVisible()).toBe(true);

    await toMap(page);
    const locks = await page.evaluate(() => [...document.querySelectorAll('#mapCards .mrow')].map(b => b.classList.contains('lockmap')));
    console.log('PROD-UNLOCK', JSON.stringify(locks.slice(0, 4)));
    expect(locks[1]).toBe(false);

    // Elegir Desierto y empezar: la música del mapa debe pedir music2.mp3.
    const music2 = page.waitForRequest(r => /music2\.mp3/.test(r.url()), { timeout: 10000 });
    await page.locator('#mapCards .mrow').nth(1).click();
    await page.click('#mapNextBtn');
    await page.waitForSelector('#charOverlay:not(.hidden)');
    await page.click('#startCharBtn');
    await music2;
    await page.waitForTimeout(600);
    const audio = await page.evaluate(() => ({
      selected: [...document.querySelectorAll('#mapCards .mrow')].findIndex(b => b.classList.contains('sel')),
      overlays: [...document.querySelectorAll('.overlay')].filter(o => !o.classList.contains('hidden')).map(o => o.id),
      res: performance.getEntriesByType('resource').map(r => r.name).filter(n => /music2\.mp3/.test(n)).length,
    }));
    console.log('PROD-MUSIC2', JSON.stringify(audio));
    expect(audio.selected).toBe(1);
    expect(audio.overlays).toEqual([]);
    // La petición music2.mp3 ya fue capturada por waitForRequest (resource timing no siempre la lista).

    // Persistencia: recargar mantiene el desbloqueo (best del bosque quedó guardado).
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(500);
    await toMap(page);
    const locks2 = await page.evaluate(() => [...document.querySelectorAll('#mapCards .mrow')].map(b => b.classList.contains('lockmap')));
    console.log('PROD-PERSIST', JSON.stringify(locks2.slice(0, 4)));
    expect(locks2[1]).toBe(false);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('Menús de portada: Tienda, Personajes y Configuración abren y vuelven', async () => {
    const browser = await chromium.launch();
    const h = await openProduction(browser);
    const page = h.page;
    const cases = [
      ['#coverShopBtn', '#shopOverlay', '#shopBackBtn'],
      ['#coverCharBtn', '#charOverlay', '#backMenuBtn'],
      ['#coverCfgBtn', '#cfgOverlay', '#cfgBackBtn'],
    ];
    for (const [open, ov, back] of cases) {
      await page.click(open);
      await page.waitForSelector(`${ov}:not(.hidden)`);
      const visible = await page.locator(ov).isVisible();
      await page.click(back);
      await page.waitForTimeout(250);
      const hidden = await page.locator(ov).isHidden();
      console.log('MENU', open, JSON.stringify({ visible, hidden }));
      expect(visible).toBe(true);
      expect(hidden).toBe(true);
      expect(await page.locator('#coverOverlay').isVisible()).toBe(true);
    }
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });
});
