const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const BASE = process.env.QA_BASE || 'http://127.0.0.1:4180';
const EVID = path.resolve(__dirname, 'evidencias');
fs.mkdirSync(EVID, { recursive: true });

function nowIso() { return new Date().toISOString(); }

class Audit {
  constructor() {
    this.tests = [];
    this.bugs = [];
    this.metrics = {};
    this.notes = [];
    this.startedAt = nowIso();
    this.t0 = Date.now();
    this.evidence = [];
  }
  async check(id, name, category, fn, opts = {}) {
    const t = Date.now();
    const rec = { id, name, category, status: 'PASS', details: '', severity: opts.severity || null, screenshot: opts.screenshot || null };
    try {
      const out = await fn();
      if (out === false) throw new Error('assertion returned false');
      if (out && typeof out === 'object') rec.details = out.detail !== undefined ? out.detail : JSON.stringify(out);
      else if (out !== undefined) rec.details = String(out);
    } catch (e) {
      rec.status = 'FAIL';
      rec.details = (e && e.message ? e.message : String(e));
      if (opts.allowFail) rec.status = 'FAIL';
    }
    rec.durationMs = Date.now() - t;
    this.tests.push(rec);
    const icon = rec.status === 'PASS' ? 'PASS' : 'FAIL';
    console.log(`[${icon}] ${id} — ${name}${rec.status === 'FAIL' ? ' :: ' + rec.details : ''}`);
    return rec;
  }
  skip(id, name, category, reason) {
    const rec = { id, name, category, status: 'SKIP', details: reason, durationMs: 0 };
    this.tests.push(rec);
    console.log(`[SKIP] ${id} — ${name} :: ${reason}`);
    return rec;
  }
  bug(id, title, severity, area, repro, expected, actual, evidence, cause) {
    this.bugs.push({ id, title, severity, area, repro, expected, actual, evidence: evidence || '', cause: cause || '' });
  }
  note(s) { this.notes.push(s); }
  summary() {
    const by = {};
    for (const t of this.tests) by[t.status] = (by[t.status] || 0) + 1;
    return { total: this.tests.length, ...by, durationMs: Date.now() - this.t0, startedAt: this.startedAt, finishedAt: nowIso() };
  }
  save(name) {
    const out = { meta: { base: BASE, file: 'index-all.html', ...this.summary() }, metrics: this.metrics, tests: this.tests, bugs: this.bugs, notes: this.notes, evidence: this.evidence };
    fs.writeFileSync(path.resolve(__dirname, name || 'results.json'), JSON.stringify(out, null, 2));
    return out;
  }
}

function contextOptions(opts = {}) {
  const o = { viewport: opts.viewport || { width: 1280, height: 720 } };
  for (const k of ['hasTouch', 'isMobile', 'deviceScaleFactor', 'userAgent', 'locale']) if (opts[k] !== undefined) o[k] = opts[k];
  return o;
}

async function openPage(browser, audit, opts = {}) {
  const ctx = await browser.newContext(contextOptions(opts));
  if (opts.clearStorage !== false) {
    await ctx.addInitScript(() => { try { localStorage.clear(); } catch (e) { } });
  }
  await ctx.addInitScript(() => {
    window.__rejections = [];
    addEventListener('unhandledrejection', e => { try { window.__rejections.push(String(e.reason)); } catch (err) { } });
  });
  const page = await ctx.newPage();
  const logs = { console: [], pageerror: [], requestfailed: [], responses: [] };
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'assert') logs.console.push(m.text()); });
  page.on('pageerror', e => logs.pageerror.push(String(e && e.stack || e)));
  page.on('requestfailed', r => { if (!/favicon/i.test(r.url())) logs.requestfailed.push(r.url() + ' ' + (r.failure() && r.failure().errorText)); });
  page.on('response', r => logs.responses.push({ url: r.url(), status: r.status() }));
  const url = `${BASE}/index-all.html?test=1&deep=1`;
  const resp = await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__svTest && window.__deep, null, { timeout: 20000 });
  await page.waitForTimeout(opts.settle || 250);
  return { ctx, page, logs, status: resp ? resp.status() : 0 };
}

async function api(page, fn, ...args) {
  return page.evaluate(({ fn, args }) => {
    const v = window.__svTest[fn];
    return typeof v === 'function' ? v(...args) : v;
  }, { fn, args });
}
async function deep(page, code) { return page.evaluate(c => window.__deep.run(c), code); }
async function snap(page) { return page.evaluate(() => window.__deep.snap()); }

async function shot(page, name) {
  const file = path.join(EVID, name.endsWith('.png') ? name : name + '.png');
  await page.screenshot({ path: file, fullPage: false });
  return path.relative(path.resolve(__dirname, '..', '..'), file).replace(/\\/g, '/');
}

function assert(cond, msg) { if (!cond) throw new Error(msg); }
function near(a, b, tol) { return Math.abs(a - b) <= tol; }

module.exports = { BASE, EVID, Audit, chromium, openPage, api, deep, snap, shot, assert, near, contextOptions };
