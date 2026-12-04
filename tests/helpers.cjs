const fs = require('fs');
const path = require('path');
const shotDir = path.resolve(__dirname, '..', '_pw-report', 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });

function attachDiagnostics(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const requestFails = [];
  page.on('console', msg => { if (['error','assert'].includes(msg.type())) consoleErrors.push({ type: msg.type(), text: msg.text() }); });
  page.on('pageerror', err => pageErrors.push(String(err && err.stack || err)));
  page.on('requestfailed', req => requestFails.push({ url: req.url(), failure: req.failure() ? req.failure().errorText : 'unknown' }));
  return { consoleErrors, pageErrors, requestFails };
}

function benign(text) { return /favicon/i.test(text || ''); }

async function screenshot(page, name) {
  const file = path.join(shotDir, name.replace(/[^a-z0-9._-]+/gi,'_'));
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

async function freshProfile(page) {
  await page.addInitScript(() => {
    try { localStorage.removeItem('sombras-cfg-v1'); localStorage.removeItem('sombras-meta-v1'); } catch(e) {}
  });
}

async function visible(page, sel) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return false;
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0 && !el.classList.contains('hidden');
  }, sel);
}

module.exports = { attachDiagnostics, benign, screenshot, freshProfile, visible, shotDir };
