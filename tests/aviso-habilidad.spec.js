// Aviso de la habilidad al empezar la partida: en compu dice "Barra espaciadora o el botón en pantalla";
// en celular no aparece, porque ahí no hay barra espaciadora.
const { test, expect } = require('@playwright/test');

const click = (page, selector, index = 0) =>
  page.evaluate(([s, i]) => { const el = document.querySelectorAll(s)[i]; if (!el) throw new Error('no existe ' + s + '[' + i + ']'); el.click(); }, [selector, index]);

async function startRun(page) {
  await page.goto('/' + (process.env.AVISO_FILE || 'index-all.html') + '?test=1');
  await page.waitForFunction(() => !!window.__svTest);
  await click(page, '#coverPlay');
  await expect(page.locator('#mapOverlay')).toBeVisible();
  await click(page, '#mapCards .mrow', 0);
  await click(page, '#mapNextBtn');
  await expect(page.locator('#charOverlay')).toBeVisible();
  await click(page, '#startCharBtn');
  await page.waitForFunction(() => window.__svTest.state === 'playing');
  await page.evaluate(() => window.__svTest.setInvincible(true));
}

/** Junta todos los avisos que se muestran durante los primeros segundos de la partida. */
async function avisos(page, ms) {
  return page.evaluate(ms => new Promise(done => {
    const vistos = new Set(), t0 = performance.now();
    (function mirar() {
      const t1 = document.getElementById('toastT1').textContent, t2 = document.getElementById('toastT2').textContent;
      if (document.getElementById('toast').classList.contains('show') && (t1 || t2)) vistos.add(t1 + ' | ' + t2);
      if (performance.now() - t0 < ms) requestAnimationFrame(mirar); else done([...vistos]);
    })();
  }), ms);
}

test('compu: al empezar avisa que la habilidad se usa con la barra espaciadora', async ({ page }) => {
  await startRun(page);
  const vistos = await avisos(page, 4000);
  expect(vistos.some(v => v.includes('Barra espaciadora')), JSON.stringify(vistos)).toBe(true);
});

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('celular: no aparece el aviso de la barra espaciadora', async ({ page }) => {
    await startRun(page);
    expect(await page.evaluate(() => window.__svTest.coarse), 'se detecta pantalla táctil').toBe(true);
    const vistos = await avisos(page, 4000);
    expect(vistos.some(v => /Barra espaciadora|Space bar|Habilidad:/.test(v)), JSON.stringify(vistos)).toBe(false);
  });
});
