const { test, expect } = require('@playwright/test');

async function openGame(browser, opts = {}) {
  const context = await browser.newContext({ viewport: opts.viewport || { width: 390, height: 844 }, hasTouch: !!opts.hasTouch, isMobile: !!opts.isMobile });
  if (opts.failSave) {
    await context.addInitScript(() => {
      const orig = Storage.prototype.setItem;
      window.__saveFail = false;
      window.__saveFailCount = 0;
      window.__setSaveFail = (on) => { window.__saveFail = !!on; };
      Storage.prototype.setItem = function(k, v) {
        if (k === 'sombras-meta-v1' && window.__saveFail) { window.__saveFailCount++; throw new Error('Simulated QuotaExceededError'); }
        return orig.call(this, k, v);
      };
    });
  }
  const page = await context.newPage();
  const pageErrors = [];
  const dialogs = [];
  page.on('pageerror', err => pageErrors.push(String(err && err.stack || err)));
  page.on('dialog', async d => { dialogs.push({ type: d.type(), message: d.message() }); await d.dismiss(); });
  await page.goto('/index-all.html?test=1', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__svTest && document.getElementById('coverOverlay'));
  return { context, page, pageErrors, dialogs };
}

async function loseRunWithCoins(page, coins) {
  await page.evaluate(() => { window.__svTest.newRun('bosque'); });
  await page.waitForFunction(() => window.__svTest?.state === 'playing');
  await page.waitForTimeout(200);
  await page.evaluate((n) => { window.__svTest.setCoins(n); }, coins);
  await page.evaluate(() => { window.__svTest.finishRun(false); });
  await page.waitForFunction(() => window.__svTest?.state === 'gameover');
  await page.waitForTimeout(150);
}

async function openShopFromEndAndSelectResist(page) {
  await page.locator('#shopEndBtn').click();
  await page.waitForFunction(() => !document.getElementById('shopOverlay').classList.contains('hidden'));
  const tile = page.locator('#shopCards button.tile', { hasText: 'Reflejos de luna' });
  if (await tile.count() > 0) await tile.first().click();
  else await page.locator('#shopCards button.tile[data-upg="resist"]').click();
  await page.waitForTimeout(100);
}

async function readResistUI(page) {
  return page.evaluate(() => {
    const meta = JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null');
    const btn = document.getElementById('buyBtn');
    const name = document.querySelector('#shopDetail .d-name')?.textContent || '';
    const level = document.querySelector('#shopDetail .d-lv b')?.textContent || '';
    const now = document.querySelectorAll('#shopDetail .d-eff b')[0]?.textContent || '';
    return { metaUps: meta?.ups || null, metaBank: meta?.bank ?? null, name, level, now, btnText: btn?.textContent || '', btnDisabled: !!btn?.disabled };
  });
}

async function buyViaUI(page) {
  await page.locator('#buyBtn').click();
  await page.waitForTimeout(200);
}

test.describe('Mejora permanente: Reflejos de luna (resist)', () => {
  test('compra desde UI se persiste, sobrevive recarga y aplica efecto real en nueva partida (móvil)', async ({ browser }) => {
    const c = await openGame(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    await loseRunWithCoins(c.page, 250);
    await openShopFromEndAndSelectResist(c.page);

    const before = await readResistUI(c.page);
    expect(before.name).toBe('Reflejos de luna');
    expect(before.level).toBe('0 / 4');
    expect(before.btnDisabled).toBeFalsy();

    await buyViaUI(c.page);

    const afterBuy = await readResistUI(c.page);
    expect(afterBuy.level).toBe('1 / 4');
    expect(afterBuy.metaUps?.resist).toBe(1);
    expect(afterBuy.btnText).toContain('Comprar');

    await c.page.locator('#shopBackBtn').click();
    await c.page.waitForTimeout(100);
    await c.page.locator('#againBtn').click();
    await c.page.waitForFunction(() => window.__svTest?.state === 'playing');
    await c.page.waitForTimeout(250);

    const inRun = await c.page.evaluate(() => {
      window.__svTest.setProtections({ inv: 0, shield: 0, hp: 20, testInv: false });
      const before = { hp: window.__svTest.player.hp, inv: window.__svTest.inv, resistLv: window.__svTest.resistLv, mmInv: window.__svTest.mmInv };
      window.__svTest.hurt(1); // ruta real de daño (no bypass)
      const after = { hp: window.__svTest.player.hp, inv: window.__svTest.inv };
      return { before, after };
    });
    expect(inRun.before.resistLv).toBe(1);
    expect(inRun.before.mmInv).toBeCloseTo(0.1, 5);
    expect(inRun.after.hp).toBe(19);
    expect(inRun.after.inv).toBeCloseTo(1.1, 5);

    await c.page.reload({ waitUntil: 'load' });
    await c.page.waitForFunction(() => window.__svTest && document.getElementById('coverOverlay'));
    await c.page.locator('#coverShopBtn').click();
    await c.page.waitForFunction(() => !document.getElementById('shopOverlay').classList.contains('hidden'));
    const tile = c.page.locator('#shopCards button.tile', { hasText: 'Reflejos de luna' });
    if (await tile.count() > 0) await tile.first().click();
    else await c.page.locator('#shopCards button.tile[data-upg="resist"]').click();
    await c.page.waitForTimeout(100);
    const afterReload = await readResistUI(c.page);
    expect(afterReload.level).toBe('1 / 4');
    expect(afterReload.metaUps?.resist).toBe(1);

    await c.page.evaluate(() => { window.__svTest.newRun('bosque'); });
    await c.page.waitForFunction(() => window.__svTest?.state === 'playing');
    await c.page.waitForTimeout(200);
    const inRunAfterReload = await c.page.evaluate(() => {
      window.__svTest.setProtections({ inv: 0, shield: 0, hp: 20, testInv: false });
      window.__svTest.hurt(1);
      return { resistLv: window.__svTest.resistLv, mmInv: window.__svTest.mmInv, inv: window.__svTest.inv, hp: window.__svTest.player.hp };
    });
    expect(inRunAfterReload.resistLv).toBe(1);
    expect(inRunAfterReload.mmInv).toBeCloseTo(0.1, 5);
    expect(inRunAfterReload.hp).toBe(19);
    expect(inRunAfterReload.inv).toBeCloseTo(1.1, 5);

    expect(c.pageErrors).toEqual([]);
    await c.context.close();
  });

  test('si falla el guardado, no confirma la compra y no persiste (móvil)', async ({ browser }) => {
    const c = await openGame(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, failSave: true });

    await loseRunWithCoins(c.page, 250);
    await openShopFromEndAndSelectResist(c.page);
    const before = await readResistUI(c.page);
    expect(before.level).toBe('0 / 4');

    await c.page.evaluate(() => window.__setSaveFail(true));
    await buyViaUI(c.page);

    const afterBuy = await readResistUI(c.page);
    expect(afterBuy.level).toBe('0 / 4');
    expect(afterBuy.now).toBe('Sin comprar');
    const toastText = await c.page.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent : ''; });
    expect(toastText).toContain('No se pudo guardar');

    await c.page.locator('#shopBackBtn').click();
    await c.page.waitForTimeout(100);
    await c.page.locator('#againBtn').click();
    await c.page.waitForFunction(() => window.__svTest?.state === 'playing');
    await c.page.waitForTimeout(200);
    await c.page.evaluate(() => { document.getElementById('quitBtn').click(); });
    await c.page.waitForTimeout(150);
    await c.page.locator('#coverShopBtn').click();
    await c.page.waitForFunction(() => !document.getElementById('shopOverlay').classList.contains('hidden'));
    const tile = c.page.locator('#shopCards button.tile', { hasText: 'Reflejos de luna' });
    if (await tile.count() > 0) await tile.first().click();
    else await c.page.locator('#shopCards button.tile[data-upg="resist"]').click();
    await c.page.waitForTimeout(100);
    const sameSession = await readResistUI(c.page);
    expect(sameSession.level).toBe('0 / 4');

    await c.page.reload({ waitUntil: 'load' });
    await c.page.waitForFunction(() => window.__svTest && document.getElementById('coverOverlay'));
    await c.page.locator('#coverShopBtn').click();
    await c.page.waitForFunction(() => !document.getElementById('shopOverlay').classList.contains('hidden'));
    const tile2 = c.page.locator('#shopCards button.tile', { hasText: 'Reflejos de luna' });
    if (await tile2.count() > 0) await tile2.first().click();
    else await c.page.locator('#shopCards button.tile[data-upg="resist"]').click();
    await c.page.waitForTimeout(100);
    const afterReload = await readResistUI(c.page);
    expect(afterReload.level).toBe('0 / 4');
    expect(afterReload.now).toBe('Sin comprar');

    expect(c.dialogs).toEqual([]);
    await c.context.close();
  });

  test('si falla el guardado, no confirma la compra y no persiste (escritorio)', async ({ browser }) => {
    const c = await openGame(browser, { viewport: { width: 1366, height: 768 }, hasTouch: false, isMobile: false, failSave: true });

    await loseRunWithCoins(c.page, 250);
    await openShopFromEndAndSelectResist(c.page);
    const before = await readResistUI(c.page);
    expect(before.level).toBe('0 / 4');

    await c.page.evaluate(() => window.__setSaveFail(true));
    await buyViaUI(c.page);

    const afterBuy = await readResistUI(c.page);
    expect(afterBuy.level).toBe('0 / 4');
    expect(afterBuy.now).toBe('Sin comprar');
    const toastText = await c.page.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent : ''; });
    expect(toastText).toContain('No se pudo guardar');

    await c.page.reload({ waitUntil: 'load' });
    await c.page.waitForFunction(() => window.__svTest && document.getElementById('coverOverlay'));
    await c.page.locator('#coverShopBtn').click();
    await c.page.waitForFunction(() => !document.getElementById('shopOverlay').classList.contains('hidden'));
    const tile2 = c.page.locator('#shopCards button.tile', { hasText: 'Reflejos de luna' });
    if (await tile2.count() > 0) await tile2.first().click();
    else await c.page.locator('#shopCards button.tile[data-upg="resist"]').click();
    await c.page.waitForTimeout(100);
    const afterReload = await readResistUI(c.page);
    expect(afterReload.level).toBe('0 / 4');
    expect(afterReload.now).toBe('Sin comprar');
    expect(c.pageErrors).toEqual([]);
    await c.context.close();
  });

  test('compra de personaje permanente: si falla el guardado hace rollback y muestra error (móvil)', async ({ browser }) => {
    const c = await openGame(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, failSave: true });

    // Preparar monedas en banco (setup), luego compra real por UI
    await loseRunWithCoins(c.page, 250);
    // ir al menú desde end
    await c.page.locator('#endMenuBtn').click();
    await c.page.waitForTimeout(150);
    await c.page.waitForFunction(() => !document.getElementById('coverOverlay').classList.contains('hidden'));

    const bankBefore = await c.page.evaluate(() => {
      try { return JSON.parse(localStorage.getItem('sombras-meta-v1')||'null')?.bank ?? null; } catch { return null; }
    });

    await c.page.locator('#coverCharBtn').click();
    await c.page.waitForFunction(() => !document.getElementById('charOverlay').classList.contains('hidden'));
    await c.page.waitForTimeout(100);

    // Elegir Elowen (bloqueada, 100 monedas) y comprar desde UI
    const target = c.page.locator('#charCards .tile, #charCards button').filter({ hasText: 'Elowen' }).first();
    await expect(target).toBeVisible();
    await target.click();
    await c.page.waitForTimeout(150);

    const buyBtn = c.page.locator('#buyCharBtn');
    await expect(buyBtn).toBeVisible();
    const buyTextBefore = await buyBtn.textContent();
    expect(buyTextBefore).toContain('100');

    await c.page.evaluate(() => window.__setSaveFail(true));
    await buyBtn.click();
    await c.page.waitForTimeout(200);

    // Debe mostrar error y NO confirmar compra
    const toastText = await c.page.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent : ''; });
    expect(toastText).toContain('No se pudo guardar');

    // El personaje no debe quedar comprado y el saldo en UI debe revertirse
    const after = await c.page.evaluate(() => {
      const buy = document.getElementById('buyCharBtn');
      const shop = document.getElementById('shopBtn');
      return {
        buyVisible: !!buy && getComputedStyle(buy).display !== 'none',
        buyText: buy?.textContent || '',
        shopText: shop?.textContent || '',
      };
    });
    expect(after.buyVisible).toBeTruthy();
    expect(after.buyText).toContain('100');
    expect(after.shopText).toContain('250');

    // Recarga: sigue sin comprarse
    await c.page.reload({ waitUntil: 'load' });
    await c.page.waitForFunction(() => window.__svTest && document.getElementById('coverOverlay'));
    await c.page.locator('#coverCharBtn').click();
    await c.page.waitForFunction(() => !document.getElementById('charOverlay').classList.contains('hidden'));
    const target2 = c.page.locator('#charCards .tile, #charCards button').filter({ hasText: 'Elowen' }).first();
    await expect(target2).toBeVisible();
    await target2.click();
    await c.page.waitForTimeout(150);
    const buyBtn2 = c.page.locator('#buyCharBtn');
    await expect(buyBtn2).toBeVisible();
    expect(await buyBtn2.textContent()).toContain('100');

    expect(c.dialogs).toEqual([]);
    await c.context.close();
  });
});
