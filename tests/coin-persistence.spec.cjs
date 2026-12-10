const { test, expect } = require('@playwright/test');

async function openGame(browser, opts = {}) {
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 720 } });
  if (opts.failSave) {
    await context.addInitScript(() => {
      const orig = Storage.prototype.setItem;
      window.__saveFail = false;
      window.__saveFailCount = 0;
      Storage.prototype.setItem = function(k, v) {
        if (k === 'sombras-meta-v1' && window.__saveFail) { window.__saveFailCount++; throw new Error('Simulated QuotaExceededError'); }
        return orig.call(this, k, v);
      };
      window.__setSaveFail = (on) => { window.__saveFail = !!on; };
      window.__getSaveFailCount = () => window.__saveFailCount;
    });
  }
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', err => pageErrors.push(String(err && err.stack || err)));
  await page.goto('/index-all.html?test=1', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__svTest && document.getElementById('coverOverlay'));
  return { context, page, pageErrors };
}

async function startRun(page) {
  await page.evaluate(() => { window.__svTest.newRun('bosque'); });
  await page.waitForFunction(() => window.__svTest?.state === 'playing');
  await page.waitForTimeout(100);
}

function readLS(page) {
  return page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null'); } catch { return { __parseError: true }; }
  });
}

function snap(page) {
  return page.evaluate(() => window.__svTest.coinSnap());
}

async function setBank(page, bank) {
  await page.evaluate((b) => {
    const meta = JSON.parse(localStorage.getItem('sombras-meta-v1') || '{}');
    meta.bank = b;
    localStorage.setItem('sombras-meta-v1', JSON.stringify(meta));
    // Evitar que pagehide/beforeunload de la recarga sobrescriba el saldo sembrado
    // con el meta en memoria (bank=0) antes de recargar.
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v) {
      if (k === 'sombras-meta-v1') return;
      return orig.call(this, k, v);
    };
  }, bank);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__svTest && document.getElementById('coverOverlay'));
}

test.describe('SURVIVOL — Monedas: transaccionalidad y recuperación', () => {
  test('A: recoger una moneda incrementa coins y bank en 1 y persiste en localStorage', async ({ browser }) => {
    const { context, page } = await openGame(browser);
    await setBank(page, 50);
    await startRun(page);

    const before = await snap(page);
    expect(before.bank).toBe(50);
    expect(before.coins).toBe(0);

    const r = await page.evaluate(() => {
      const before = window.__svTest.coinSnap();
      // calcula valor raw para +1 moneda exacta usando el multiplicador real del juego
      const ok = window.__svTest.collectNCoins(1);
      return { ok, before, after: window.__svTest.coinSnap(), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(r.ok).toBe(true);
    expect(r.after.coins).toBe(r.before.coins + 1);
    expect(r.after.bank).toBe(51);
    expect(r.after.bankedPart).toBe(r.after.coins);
    expect(r.ls.bank).toBe(51);
    expect(r.after.coins - r.before.coins).toBe(r.after.bank - r.before.bank);
    await context.close();
  });

  test('B: recoger diez monedas individuales por flujo real suma exactamente 10 y persiste 60', async ({ browser }) => {
    const { context, page } = await openGame(browser);
    await setBank(page, 50);
    await startRun(page);

    const before = await snap(page);
    expect(before.bank).toBe(50);

    const result = await page.evaluate(() => {
      const steps = [];
      for (let i = 0; i < 10; i++) {
        const ok = window.__svTest.collectNCoins(1); // +1 moneda real por pickup (mult. real)
        const s = window.__svTest.coinSnap();
        steps.push({ i, ok, coins: s.coins, bank: s.bank, bankedPart: s.bankedPart, lsBank: JSON.parse(localStorage.getItem('sombras-meta-v1')||'null')?.bank ?? null });
      }
      return { steps, final: window.__svTest.coinSnap(), ls: JSON.parse(localStorage.getItem('sombras-meta-v1')||'null') };
    });
    expect(result.steps.every(s => s.ok)).toBe(true);
    expect(result.final.coins).toBe(10);
    expect(result.final.bank).toBe(60);
    expect(result.final.bankedPart).toBe(10);
    expect(result.ls.bank).toBe(60);
    // cada paso incrementa exactamente 1
    for (let i = 0; i < 10; i++) {
      expect(result.steps[i].coins).toBe(i + 1);
      expect(result.steps[i].bank).toBe(51 + i);
    }
    await context.close();
  });

  test('C: fallo de almacenamiento en addCoins hace rollback y recupera pendientes en la siguiente recolección', async ({ browser }) => {
    const { context, page } = await openGame(browser, { failSave: true });
    await page.evaluate(() => window.__setSaveFail(false));
    await setBank(page, 50);
    // re-inject failSave toggle after reload by setting flag via init script state? reload keeps init script but we need to ensure toggle exists
    await page.evaluate(() => { if (window.__setSaveFail) window.__setSaveFail(false); });
    await startRun(page);

    const before = await snap(page);
    expect(before.bank).toBe(50);

    // Force failure and collect 1 coin
    await page.evaluate(() => { window.__setSaveFail(true); });
    const afterFail = await page.evaluate(() => {
      const r = window.__svTest.collectNCoins(1);
      return { r, snap: window.__svTest.coinSnap(), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(afterFail.r).toBe(true);
    // coins shows the collected coin (HUD)
    expect(afterFail.snap.coins).toBe(1);
    // bank rolled back
    expect(afterFail.snap.bank).toBe(50);
    // bankedPart not advanced
    expect(afterFail.snap.bankedPart).toBe(0);
    // localStorage still old value
    expect(afterFail.ls.bank).toBe(50);

    // Restore storage and collect second coin: should deposit BOTH pending (2)
    await page.evaluate(() => { window.__setSaveFail(false); });
    const afterRecover = await page.evaluate(() => {
      const r = window.__svTest.collectNCoins(1);
      return { r, snap: window.__svTest.coinSnap(), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(afterRecover.r).toBe(true);
    expect(afterRecover.snap.coins).toBe(2);
    expect(afterRecover.snap.bank).toBe(52);
    expect(afterRecover.snap.bankedPart).toBe(2);
    expect(afterRecover.ls.bank).toBe(52);
    await context.close();
  });

  test('D: fallo en bankRun hace rollback, permite reintentar y no duplica', async ({ browser }) => {
    const { context, page } = await openGame(browser, { failSave: true });
    await page.evaluate(() => { window.__setSaveFail(false); });
    await setBank(page, 50);
    await page.evaluate(() => { window.__setSaveFail(false); });
    await startRun(page);

    // Create pending coins while save fails (+3 y +2 monedas reales)
    await page.evaluate(() => { window.__setSaveFail(true); });
    await page.evaluate(() => { window.__svTest.collectNCoins(3); window.__svTest.collectNCoins(2); });
    const pendingState = await snap(page);
    expect(pendingState.coins).toBe(5);
    expect(pendingState.bank).toBe(50); // rolled back
    expect(pendingState.bankedPart).toBe(0);
    expect(pendingState.runBanked).toBe(false);

    // bankRun fails
    const failBankRun = await page.evaluate(() => {
      const before = window.__svTest.coinSnap();
      const after = window.__svTest.callBankRun();
      return { before, after, ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(failBankRun.after.bank).toBe(50);
    expect(failBankRun.after.bankedPart).toBe(0);
    expect(failBankRun.after.runBanked).toBe(false); // must allow retry
    expect(failBankRun.ls.bank).toBe(50);

    // Restore and retry bankRun
    await page.evaluate(() => { window.__setSaveFail(false); });
    const okBankRun = await page.evaluate(() => {
      const after = window.__svTest.callBankRun();
      return { after, ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(okBankRun.after.bank).toBe(55);
    expect(okBankRun.after.bankedPart).toBe(5);
    expect(okBankRun.after.runBanked).toBe(true);
    expect(okBankRun.ls.bank).toBe(55);

    // Repeat bankRun/savePartial - no duplication
    const repeat = await page.evaluate(() => {
      window.__svTest.callBankRun();
      window.__svTest.callBankRun();
      window.__svTest.callSavePartial();
      window.__svTest.callSavePartial();
      return { snap: window.__svTest.coinSnap(), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(repeat.snap.bank).toBe(55);
    expect(repeat.snap.bankedPart).toBe(5);
    expect(repeat.ls.bank).toBe(55);
    await context.close();
  });

  test('E: fallo en savePartial hace rollback, permite reintentar y conserva evalAch/guardado', async ({ browser }) => {
    const { context, page } = await openGame(browser, { failSave: true });
    await page.evaluate(() => { window.__setSaveFail(false); });
    await setBank(page, 50);
    await page.evaluate(() => { window.__setSaveFail(false); });
    await startRun(page);

    // Create pending coins while save fails (+4 monedas reales)
    await page.evaluate(() => { window.__setSaveFail(true); });
    await page.evaluate(() => { window.__svTest.collectNCoins(4); });
    const pending = await snap(page);
    expect(pending.coins).toBe(4);
    expect(pending.bank).toBe(50);
    expect(pending.bankedPart).toBe(0);

    // savePartial fails -> rollback
    const failSavePartial = await page.evaluate(() => {
      const after = window.__svTest.callSavePartial();
      return { after, ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(failSavePartial.after.bank).toBe(50);
    expect(failSavePartial.after.bankedPart).toBe(0);
    expect(failSavePartial.after.runBanked).toBe(false);
    expect(failSavePartial.ls.bank).toBe(50);

    // Restore and retry savePartial
    await page.evaluate(() => { window.__setSaveFail(false); });
    const ok = await page.evaluate(() => {
      const after = window.__svTest.callSavePartial();
      return { after, ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(ok.after.bank).toBe(54);
    expect(ok.after.bankedPart).toBe(4);
    expect(ok.ls.bank).toBe(54);

    // evalAch still works (achievements evaluated via savePartial path; meta saved)
    const achCheck = await page.evaluate(() => {
      const meta = JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null');
      return { hasStats: !!meta?.stats, games: meta?.stats?.games ?? null, bank: meta?.bank };
    });
    expect(achCheck.hasStats).toBe(true);
    expect(achCheck.bank).toBe(54);

    // Repeat: no duplication
    const repeat = await page.evaluate(() => {
      window.__svTest.callSavePartial();
      window.__svTest.callSavePartial();
      return { snap: window.__svTest.coinSnap(), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(repeat.snap.bank).toBe(54);
    expect(repeat.ls.bank).toBe(54);
    await context.close();
  });

  test('F: repetición de savePartial/bankRun/cierre no duplica después del primer depósito exitoso', async ({ browser }) => {
    const { context, page } = await openGame(browser);
    await setBank(page, 50);
    await startRun(page);

    await page.evaluate(() => {
      window.__svTest.collectNCoins(3);
      window.__svTest.collectNCoins(3);
    });
    const once = await snap(page);
    expect(once.coins).toBe(6);
    expect(once.bank).toBe(56);

    const repeated = await page.evaluate(() => {
      for (let i = 0; i < 5; i++) { window.__svTest.callSavePartial(); window.__svTest.callBankRun(); }
      // simulate close events calling savePartial path (same function) and beforeunload saveMeta
      window.__svTest.callSavePartial();
      return { snap: window.__svTest.coinSnap(), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(repeated.snap.bank).toBe(56);
    expect(repeated.snap.bankedPart).toBe(6);
    expect(repeated.ls.bank).toBe(56);
    await context.close();
  });

  test('G: persistencia real tras recarga conserva el saldo exacto', async ({ browser }) => {
    const { context, page } = await openGame(browser);
    await setBank(page, 50);
    await startRun(page);

    await page.evaluate(() => {
      window.__svTest.collectNCoins(2);
      window.__svTest.collectNCoins(5);
    });
    const beforeReload = await snap(page);
    const lsBefore = await readLS(page);
    expect(beforeReload.bank).toBe(57);
    expect(lsBefore.bank).toBe(57);

    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__svTest && document.getElementById('coverOverlay'));
    const afterReload = await page.evaluate(() => {
      const meta = JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null');
      return { bank: meta?.bank ?? null, coins: window.__svTest.coins };
    });
    expect(afterReload.bank).toBe(57);
    // coins is run state (reset on reload/start), bank is permanent
    expect(afterReload.coins).toBe(0);
    await context.close();
  });

  test('H: integridad (coinFrac, dedupe p.collected, HUD/tienda/logros, muerte/victoria/cambio de mapa no duplican)', async ({ browser }) => {
    const { context, page } = await openGame(browser);
    await setBank(page, 50);
    await startRun(page);

    // coinFrac integrity: use fractional addCoins via real collect of small value? coin value is floored via COIN_RATE etc.
    // We'll assert coinFrac remains a finite number within [0,1) and coin accounting is integer-safe.
    const fracCheck = await page.evaluate(() => {
      const before = window.__svTest.coinSnap();
      // collect real coins through real flow (+1 moneda real por pickup)
      window.__svTest.collectNCoins(1);
      window.__svTest.collectNCoins(1);
      const after = window.__svTest.coinSnap();
      return { beforeCoinFrac: before.coinFrac, afterCoinFrac: after.coinFrac, afterCoins: after.coins, afterBank: after.bank, beforeBank: before.bank };
    });
    expect(Number.isFinite(fracCheck.afterCoinFrac)).toBe(true);
    expect(fracCheck.afterCoinFrac).toBeGreaterThanOrEqual(0);
    expect(fracCheck.afterCoinFrac).toBeLessThan(1);
    expect(fracCheck.afterCoins).toBe(2);
    expect(fracCheck.afterBank).toBe(52);

    // Dedup by p.collected on same pickup object (flujo real collect(), vía hook test-only)
    const dedupe = await page.evaluate(() => window.__svTest.collectCoinTwice());
    expect(dedupe.collected).toBe(true);
    expect(dedupe.mid.coins).toBe(dedupe.before.coins + 1);
    expect(dedupe.after.coins).toBe(dedupe.mid.coins); // no double count
    expect(dedupe.after.bank).toBe(dedupe.mid.bank);

    // HUD: #shopBank (DOM) refleja meta.bank; #endCoins no existe en este HTML
    // (la pantalla de fin se construye en renderEnd), el contador principal es Canvas (coins).
    const ui = await page.evaluate(() => {
      window.__svTest.callSavePartial();
      return {
        endCoinsExists: !!document.getElementById('endCoins'),
        endCoins: document.getElementById('endCoins')?.textContent || '',
        shopBank: document.getElementById('shopBank')?.textContent || '',
        bank: window.__svTest.bank,
        coins: window.__svTest.coins,
      };
    });
    if (ui.endCoinsExists) expect(ui.endCoins).toContain(String(ui.coins));
    expect(ui.shopBank).toContain(String(ui.bank));

    // Death: no duplication/loss
    const beforeDeath = await snap(page);
    await page.evaluate(() => { window.__svTest.finishRun(false); });
    await page.waitForFunction(() => window.__svTest?.state === 'gameover');
    const afterDeath = await snap(page);
    const lsAfterDeath = await readLS(page);
    expect(afterDeath.bank).toBe(beforeDeath.bank); // no new coins added by finish beyond stipend; but stipend was 0-ish? elapsed small; may add stipend coins
    // The key property: bank equals coins deposited total (no double). Verify by checking localStorage matches.
    expect(lsAfterDeath.bank).toBe(afterDeath.bank);
    expect(afterDeath.runBanked).toBe(true);

    // Start new run after death (change map) and ensure no duplication
    await page.evaluate(() => { window.__svTest.newRun('cueva'); });
    await page.waitForFunction(() => window.__svTest?.state === 'playing');
    const afterNewRun = await snap(page);
    const lsAfterNewRun = await readLS(page);
    expect(afterNewRun.coins).toBe(0);
    expect(afterNewRun.bankedPart).toBe(0);
    expect(afterNewRun.runBanked).toBe(false);
    expect(afterNewRun.bank).toBe(lsAfterDeath.bank);
    expect(lsAfterNewRun.bank).toBe(lsAfterDeath.bank);

    // Win flow: collect then win, no duplicate
    await page.evaluate(() => { window.__svTest.collectNCoins(2); });
    const beforeWin = await snap(page);
    await page.evaluate(() => { window.__svTest.finishRun(true); });
    await page.waitForFunction(() => window.__svTest?.state === 'gameover' || window.__svTest?.state === 'won');
    const afterWin = await snap(page);
    const lsAfterWin = await readLS(page);
    expect(lsAfterWin.bank).toBe(afterWin.bank);
    expect(afterWin.runBanked).toBe(true);
    expect(afterWin.bank).toBeGreaterThanOrEqual(beforeWin.bank + 2); // +2 monedas recogidas (stipend puede sumar aparte)
    // second finish/bank attempts no-op
    const afterWinRepeat = await page.evaluate(() => {
      window.__svTest.callBankRun(); window.__svTest.callSavePartial();
      return { snap: window.__svTest.coinSnap(), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(afterWinRepeat.snap.bank).toBe(afterWin.bank);
    expect(afterWinRepeat.ls.bank).toBe(afterWin.bank);
    await context.close();
  });

  test('I: recompensa de oro de applyChoice suma exactamente 10 y deposita una sola vez (con rollback si falla)', async ({ browser }) => {
    const { context, page } = await openGame(browser, { failSave: true });
    await page.evaluate(() => window.__setSaveFail(false));
    await setBank(page, 50);
    await page.evaluate(() => window.__setSaveFail(false));
    await startRun(page);

    // Con fallo: +10 en coins (HUD), bank rollback
    await page.evaluate(() => window.__setSaveFail(true));
    const failGold = await page.evaluate(() => {
      const after = window.__svTest.applyGoldChoice();
      return { after, ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(failGold.after.coins).toBe(10);
    expect(failGold.after.bank).toBe(50);
    expect(failGold.after.bankedPart).toBe(0);
    expect(failGold.ls.bank).toBe(50);

    // Sin fallo: savePartial deposita las 10 pendientes, una sola vez
    await page.evaluate(() => window.__setSaveFail(false));
    const okGold = await page.evaluate(() => {
      const after = window.__svTest.callSavePartial();
      window.__svTest.callSavePartial();
      return { after: window.__svTest.coinSnap(), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(okGold.after.coins).toBe(10);
    expect(okGold.after.bank).toBe(60);
    expect(okGold.after.bankedPart).toBe(10);
    expect(okGold.ls.bank).toBe(60);
    await context.close();
  });

  test('J: recompensa de logro con fallo de almacenamiento hace rollback y se acredita exactamente una vez al reintentar', async ({ browser }) => {
    const { context, page } = await openGame(browser, { failSave: true });
    await page.evaluate(() => window.__setSaveFail(false));
    await setBank(page, 50);
    await page.evaluate(() => window.__setSaveFail(false));
    await startRun(page);

    // Sembrar condición de a_bes30 (coins:10, seen>=30) y fallar el guardado de evalAch
    await page.evaluate(() => { window.__svTest.seedSeenForTest(30); window.__setSaveFail(true); });
    const failAch = await page.evaluate(() => {
      const after = window.__svTest.callSavePartial();
      return { after, ach: window.__svTest.achOf('a_bes30'), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(failAch.after.bank).toBe(50); // rollback: recompensa no acreditada
    expect(failAch.ach).toBe(0); // rollback: bandera revertida (reintentable)
    expect(failAch.ls.bank).toBe(50);
    expect(failAch.ls.ach?.a_bes30 ?? 0).toBe(0);

    // Restaurar: evalAch acredita exactamente una vez
    await page.evaluate(() => window.__setSaveFail(false));
    const okAch = await page.evaluate(() => {
      const after = window.__svTest.callSavePartial();
      window.__svTest.callSavePartial();
      return { after: window.__svTest.coinSnap(), ach: window.__svTest.achOf('a_bes30'), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(okAch.after.bank).toBe(60);
    expect(okAch.ach).toBe(1);
    expect(okAch.ls.bank).toBe(60);
    expect(okAch.ls.ach.a_bes30).toBe(1);
    await context.close();
  });

  test('K: recompensa del jefe final deposita bn exactamente una vez y hace rollback si falla el guardado', async ({ browser }) => {
    const { context, page } = await openGame(browser, { failSave: true });
    await page.evaluate(() => window.__setSaveFail(false));
    await setBank(page, 50);
    await page.evaluate(() => window.__setSaveFail(false));
    await startRun(page);

    // Con fallo: coins += bn (HUD), bank rollback
    await page.evaluate(() => window.__setSaveFail(true));
    const failBoss = await page.evaluate(() => {
      const r = window.__svTest.killFinalBossForTest();
      return { r, ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(failBoss.r).not.toBeNull();
    expect(failBoss.r.bn).toBeGreaterThan(0);
    expect(failBoss.r.after.coins).toBe(failBoss.r.before.coins + failBoss.r.bn);
    expect(failBoss.r.after.bank).toBe(50);
    expect(failBoss.r.after.bankedPart).toBe(failBoss.r.before.bankedPart);
    expect(failBoss.ls.bank).toBe(50);

    // Sin fallo: savePartial deposita bn una sola vez y evalAch acredita el logro del jefe final (+50), sin duplicar al repetir
    await page.evaluate(() => window.__setSaveFail(false));
    const okBoss = await page.evaluate(() => {
      const after = window.__svTest.callSavePartial();
      window.__svTest.callSavePartial();
      return { after: window.__svTest.coinSnap(), ls: JSON.parse(localStorage.getItem('sombras-meta-v1') || 'null') };
    });
    expect(okBoss.after.coins).toBe(failBoss.r.after.coins);
    expect(okBoss.after.bank).toBe(50 + failBoss.r.bn + 50);
    expect(okBoss.after.bankedPart).toBe(failBoss.r.after.coins);
    expect(okBoss.ls.bank).toBe(50 + failBoss.r.bn + 50);
    expect(okBoss.ls.ach[failBoss.r.achId]).toBe(1);
    await context.close();
  });
});
