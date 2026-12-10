const { chromium } = require('@playwright/test');
const BASE = process.env.DEEP_BASE || 'http://127.0.0.1:4174';

function contextOptions(opts = {}) {
  const o = { viewport: opts.viewport || { width: 1280, height: 720 } };
  for (const k of ['hasTouch', 'isMobile', 'deviceScaleFactor', 'userAgent']) if (opts[k] !== undefined) o[k] = opts[k];
  return o;
}

async function openDeep(browser, opts = {}) {
  const ctx = await browser.newContext(contextOptions(opts));
  if (opts.clearStorage) {
    await ctx.addInitScript(() => { try { localStorage.clear(); } catch (e) { } });
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + String(e && e.stack || e)));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'assert') errors.push('console: ' + m.text()); });
  page.on('requestfailed', r => {
    if (!/favicon/i.test(r.url())) errors.push('requestfailed: ' + r.url() + ' ' + (r.failure() && r.failure().errorText));
  });
  const url = `${BASE}/index-all.html?deep=1&test=1`;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__deep && window.__svTest, null, { timeout: 20000 });
  return { ctx, page, errors };
}

async function openProduction(browser, opts = {}) {
  const ctx = await browser.newContext(contextOptions(opts));
  // Limpia solo en la primera carga: permite probar persistencia tras recargar.
  await ctx.addInitScript(() => {
    try {
      if (!localStorage.getItem('__audit_boot')) {
        localStorage.clear();
        localStorage.setItem('__audit_boot', '1');
      }
    } catch (e) { }
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + String(e && e.stack || e)));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'assert') errors.push('console: ' + m.text()); });
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  return { ctx, page, errors };
}

async function deep(page, code) {
  return page.evaluate(c => window.__deep.run(c), code);
}
async function snap(page) {
  return page.evaluate(() => window.__deep.snap());
}
async function api(page, fn, ...args) {
  return page.evaluate(({ fn, args }) => {
    const v = window.__svTest[fn];
    return typeof v === 'function' ? v(...args) : v;
  }, { fn, args });
}
async function setVal(page, expr) { return deep(page, expr); }

async function labStart(page, map = 'bosque') {
  await api(page, 'newRun', map);
  await deep(page, 'stopSpawns(); enemies.length=0; setInvincible(true);');
  await page.waitForTimeout(120);
}

// Crea un enemigo inmóvil con mucha vida y devuelve un handle para medir daño.
async function dummy(page, { kind = 'moth', dx = 40, dy = 0, hp = 1e9 } = {}) {
  return page.evaluate(({ kind, dx, dy, hp }) => {
    return window.__deep.run(`(()=>{ const e=makeEnemy('${kind}', player.x+(${dx}), player.y+(${dy})); e.hp=e.maxHp=${hp}; e.sp=0; e.dmg=0; e.aggro=0; enemies.push(e); window.__dummy=e; return e.id; })()`);
  }, { kind, dx, dy, hp });
}

async function damageOf(page) {
  return page.evaluate(() => window.__deep.run('window.__dummy ? (window.__dummy.maxHp - window.__dummy.hp) : null'));
}

async function clearDummies(page) {
  await page.evaluate(() => window.__deep.run('enemies.length=0; window.__dummy=null; finalBoss=null;'));
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

module.exports = {
  BASE, chromium, openDeep, openProduction, deep, snap, api, setVal, labStart, dummy, damageOf, clearDummies, sleep
};
