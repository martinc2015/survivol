// Golpe de un enemigo al personaje, igual que en la versión vieja que andaba bien:
// le quita vida y lo hace parpadear, el personaje no cambia de lugar y los enemigos que lo rodean
// no salen despedidos de golpe (antes, cada golpe los empujaba lejos de un salto en un solo cuadro).
const { test, expect } = require('@playwright/test');

const FILE = process.env.GOLPE_FILE || 'index-all.html';
const MAPS = ['bosque', 'desierto', 'selva', 'frondoso', 'encantado', 'ciudad', 'carcel', 'carretera', 'puerto', 'mina'];

const T = (page, expr) => page.evaluate(`(()=>{const T=window.__svTest;return ${expr}})()`);
const click = (page, selector, index = 0) =>
  page.evaluate(([s, i]) => { const el = document.querySelectorAll(s)[i]; if (!el) throw new Error('no existe ' + s + '[' + i + ']'); el.click(); }, [selector, index]);

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return errors;
}

/** Entra a jugar por los menús reales, con todos los personajes desbloqueados. */
async function startRun(page, { map = 'bosque', charIndex = 0 } = {}) {
  await page.goto(`/${FILE}?test=1`);
  await page.waitForFunction(() => !!window.__svTest);
  await page.evaluate(() => {
    const k = 'sombras-meta-TEST', m = JSON.parse(localStorage.getItem(k) || 'null') || {};
    m.chars = m.chars || {}; for (const id of window.__svTest.charIds) m.chars[id] = 1;
    localStorage.setItem(k, JSON.stringify(m));
  });
  await page.reload();
  await page.waitForFunction(() => !!window.__svTest);
  await click(page, '#coverPlay');
  await expect(page.locator('#mapOverlay')).toBeVisible();
  await click(page, '#mapCards .mrow', await T(page, `T.mapIds.indexOf(${JSON.stringify(map)})`));
  await click(page, '#diffRow [data-d="normal"]');
  await click(page, '#mapNextBtn');
  await expect(page.locator('#charOverlay')).toBeVisible();
  await click(page, '#charCards .crow', charIndex);
  await click(page, '#startCharBtn');
  await page.waitForFunction(() => window.__svTest.state === 'playing');
}

/**
 * Corre dentro de la página: rodea al personaje quieto de enemigos reales (y los repone, porque las armas
 * los matan) y, en cada cuadro en que lo golpean, mide cuánto se movió cada enemigo cercano en ese cuadro.
 */
function medirGolpes({ cuadros }) {
  const T = window.__svTest, SEGUIR = 220, PEGADO = 42;
  return new Promise(done => {
    T.killAll(); T.setInvincible(false); T.setProtections({ hp: 100000, inv: 0, shield: 0, revive: 0 });
    const base = T.player, hp0 = base.hp;
    let n = 0, hpPrev = hp0, golpes = 0, vidaQuitada = 0, parpadeo = false, saltoGolpe = 0, saltoSinGolpe = 0, moverMundo = 0;
    let prev = new Map();
    function cuadro() {
      T.killFar(SEGUIR);
      if (n % 20 === 0) T.spawnAround(10, 14, 'b_oso');
      const p = T.player, ahora = new Map(T.enemyPos(SEGUIR).map(e => [e.id, e]));
      const golpeado = p.hp < hpPrev;
      if (golpeado) { golpes++; vidaQuitada += hpPrev - p.hp; }
      hpPrev = 100000;
      if (T.inv > 0) parpadeo = true;
      moverMundo = Math.max(moverMundo, Math.hypot(p.x - base.x, p.y - base.y));
      // Cuánto se alejó del personaje, en este cuadro, cada enemigo que estaba pegado y sigue vivo.
      let salto = 0;
      for (const [id, e] of prev) {
        const a = ahora.get(id); if (!a) continue; // murió: no cuenta
        const d0 = Math.hypot(e.x - p.x, e.y - p.y); if (d0 > PEGADO) continue;
        salto = Math.max(salto, Math.hypot(a.x - p.x, a.y - p.y) - d0);
      }
      if (golpeado) saltoGolpe = Math.max(saltoGolpe, salto); else saltoSinGolpe = Math.max(saltoSinGolpe, salto);
      prev = ahora;
      T.setProtections({ hp: 100000 }); // que nunca muera: la vida se vuelve a llenar en cada cuadro
      if (++n < cuadros) requestAnimationFrame(cuadro);
      else done({
        golpes, vidaQuitada, parpadeo,
        saltoEnemigosAlGolpear: +saltoGolpe.toFixed(1), saltoEnemigosSinGolpe: +saltoSinGolpe.toFixed(1),
        movimientoDelPersonaje: +moverMundo.toFixed(2)
      });
    }
    requestAnimationFrame(cuadro);
  });
}

async function comprobar(page) {
  const r = await page.evaluate(medirGolpes, { cuadros: 420 });
  const info = JSON.stringify(r);
  expect(r.golpes, 'recibió golpes de enemigos: ' + info).toBeGreaterThanOrEqual(2);
  expect(r.vidaQuitada, 'le quitaron vida: ' + info).toBeGreaterThan(0);
  expect(r.parpadeo, 'parpadeó al ser golpeado: ' + info).toBe(true);
  expect(r.movimientoDelPersonaje, 'el personaje no cambió de lugar: ' + info).toBeLessThan(0.01);
  // Las armas alejan a un enemigo a lo sumo ~15 píxeles por cuadro; el empujón que se sacó los mandaba a 40 o más.
  expect(r.saltoEnemigosAlGolpear, 'los enemigos no salen despedidos al golpear: ' + info).toBeLessThan(30);
  return r;
}

test.describe('Golpe de enemigo: como la versión vieja', () => {
  for (let i = 0; i < 16; i++) {
    test(`personaje #${i + 1}: lo golpean enemigos reales y nada salta de lugar`, async ({ page }) => {
      const errors = watchErrors(page);
      await startRun(page, { charIndex: i });
      await comprobar(page);
      expect(errors).toEqual([]);
    });
  }

  for (const map of MAPS) {
    test(`mapa ${map}: la Farolera golpeada y los enemigos quedan en su lugar`, async ({ page }) => {
      const errors = watchErrors(page);
      await startRun(page, { map });
      await comprobar(page);
      expect(errors).toEqual([]);
    });
  }

  test.describe('en celular', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    test('celular vertical: golpe de enemigo sin saltos', async ({ page }) => {
      const errors = watchErrors(page);
      await startRun(page);
      await comprobar(page);
      expect(errors).toEqual([]);
    });
  });
});
