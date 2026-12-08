// Validación de la versión fusionada: base v1.370 (B) + optimizaciones de A.
// Usa los ganchos window.__svTest (solo con ?test=1) y la interfaz real de los menús.
const { test, expect } = require('@playwright/test');

const MAPS = ['bosque', 'desierto', 'selva', 'frondoso', 'encantado', 'ciudad', 'carcel', 'carretera', 'puerto', 'mina'];
const NIGHTMARES = MAPS.slice(4);
const DIFFS = ['normal', 'media', 'dificil'];

const wait = ms => new Promise(r => setTimeout(r, ms));

/** Junta errores de la página (excepciones y console.error) para comprobar que no haya ninguno. */
function watchErrors(page) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return errors;
}

const T = (page, expr) => page.evaluate(`(()=>{const T=window.__svTest;return ${expr}})()`);
const click = (page, selector, index = 0) =>
  page.evaluate(([s, i]) => { const el = document.querySelectorAll(s)[i]; if (!el) throw new Error('no existe ' + s + '[' + i + ']'); el.click(); }, [selector, index]);

/** Recorre los menús reales: portada → mapa → dificultad → personaje → jugar. */
async function startRun(page, { file = 'index-all.html', map = 'bosque', diff = 'normal', charIndex = 0, unlockAllChars = false } = {}) {
  await page.goto(`/${file}?test=1`);
  await page.waitForFunction(() => !!window.__svTest);
  if (unlockAllChars) {
    // index-all.html desbloquea CHARS antes de que se agreguen los 6 personajes de Pesadilla
    // (comportamiento heredado de v1.370): se desbloquean por el guardado de prueba y se recarga.
    await page.evaluate(() => {
      const k = 'sombras-meta-TEST', m = JSON.parse(localStorage.getItem(k) || 'null') || {};
      m.chars = m.chars || {}; for (const id of window.__svTest.charIds) m.chars[id] = 1;
      localStorage.setItem(k, JSON.stringify(m));
    });
    await page.reload();
    await page.waitForFunction(() => !!window.__svTest);
  }
  await click(page, '#coverPlay');
  await expect(page.locator('#mapOverlay')).toBeVisible();
  const mapIndex = await T(page, `T.mapIds.indexOf(${JSON.stringify(map)})`);
  expect(mapIndex, `mapa ${map} existe`).toBeGreaterThanOrEqual(0);
  await click(page, '#mapCards .mrow', mapIndex);
  await click(page, `#diffRow [data-d="${diff}"]`);
  await click(page, '#mapNextBtn');
  await expect(page.locator('#charOverlay')).toBeVisible();
  await click(page, '#charCards .crow', charIndex);
  await click(page, '#startCharBtn');
  await page.waitForFunction(() => window.__svTest.state === 'playing');
  await T(page, 'T.setInvincible(true)');
}

async function hold(page, key, ms) {
  await page.keyboard.down(key); await wait(ms); await page.keyboard.up(key);
}

/** Convierte coordenadas del HUD (botones/joystick) a coordenadas de pantalla.
 *  Desde la segunda etapa el HUD se dibuja en su propio lienzo, sin el desplazamiento subpíxel de la cámara. */
async function viewToScreen(page, vx, vy) {
  return page.evaluate(([vx, vy]) => {
    const c = document.getElementById('game'), r = c.getBoundingClientRect(), PX = window.__svTest.getPX();
    return { x: r.left + vx * r.width * PX / c.width, y: r.top + vy * r.height * PX / c.height };
  }, [vx, vy]);
}

// ---------------------------------------------------------------- Carga, versión y datos
test.describe('Carga y contenido', () => {
  test('index.html carga sin errores, muestra VER 1.370 y bloquea mapas sin progreso', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/index.html?test=1');
    await page.waitForFunction(() => !!window.__svTest);
    await expect(page.locator('.cover-version')).toContainText('VER: 1.370');
    await click(page, '#coverPlay');
    await expect(page.locator('#mapOverlay')).toBeVisible();
    // Partida nueva: solo el primer mapa abierto (9 bloqueados, incluidas las 6 Pesadillas).
    await expect(page.locator('#mapCards .mrow')).toHaveCount(10);
    await expect(page.locator('#mapCards .mrow.lockmap')).toHaveCount(9);
    expect(errors).toEqual([]);
  });

  test('datos: 10 mapas, 3 dificultades, 16 personajes y balance de v1.370 intacto', async ({ page }) => {
    await page.goto('/index-all.html?test=1');
    await page.waitForFunction(() => !!window.__svTest);
    expect(await T(page, 'T.mapIds')).toEqual(MAPS);
    expect(await T(page, 'T.diffIds')).toEqual(DIFFS);
    expect((await T(page, 'T.charIds')).length).toBe(16);
    expect(await T(page, 'T.balance')).toEqual({ COIN_RATE: 0.1, XP_RATE: 0.3, MAP_STEP: 1.2, FINAL_HP_MUL: 2, ENEMY_DAMAGE_MULTIPLIER: 2.75, RUN_STIPEND: 12, MAP_COIN_STEP: 1.44 });
  });

  test('index-all.html: todo desbloqueado y guardado aparte', async ({ page }) => {
    await page.goto('/index-all.html?test=1');
    await page.waitForFunction(() => !!window.__svTest);
    await expect(page).toHaveTitle(/\[TEST\]/);
    await click(page, '#coverPlay');
    await expect(page.locator('#mapCards .mrow.lockmap')).toHaveCount(0);
    const keys = await page.evaluate(() => Object.keys(localStorage));
    expect(keys).not.toContain('sombras-meta-v1');
  });

  test('guardado viejo (formato previo a v1.370) se carga sin errores', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
      localStorage.setItem('sombras-meta-v1', JSON.stringify({ chars: { farolera: 1, rastreador: 1, guardian: 1 }, bank: 123, ups: {}, wins: {}, best: {}, found: {}, ach: {}, ms: {}, bd: {}, bk: {}, stats: { games: 3, kills: 50, boss: 0, jefes: 0, brk: 0, coins: 10, maxLv: 4 } }));
    });
    await page.goto('/index.html?test=1');
    await page.waitForFunction(() => !!window.__svTest);
    await click(page, '#coverCharBtn');
    await expect(page.locator('#shopBtn')).toContainText('123');
    expect(errors).toEqual([]);
  });
});

// ---------------------------------------------------------------- 10 mapas × 3 dificultades
test.describe('Mapas y dificultades', () => {
  for (const map of MAPS) for (const diff of DIFFS) {
    test(`${map} / ${diff}: arranca, se juega y respeta colisiones`, async ({ page }) => {
      const errors = watchErrors(page);
      await startRun(page, { map, diff });
      expect(await T(page, 'T.map')).toBe(map);
      expect(await T(page, 'T.diff')).toBe(diff);
      const tier = await T(page, 'T.mapTier');
      if (NIGHTMARES.includes(map)) expect(tier).toBeGreaterThan(1); else expect(tier).toBeGreaterThanOrEqual(1);
      // Recorre el mapa en zigzag (genera chunks nuevos y prueba las colisiones del escenario).
      let inSolid = 0;
      for (const k of ['d', 's', 'a', 'w', 'd']) {
        await page.keyboard.down(k);
        for (let i = 0; i < 6; i++) { await wait(120); if (await T(page, 'T.playerInSolid()')) inSolid++; }
        await page.keyboard.up(k);
      }
      const st = await T(page, '({state:T.state,elapsed:T.elapsed,enemies:T.enemies,hp:T.player.hp})');
      expect(st.state).toBe('playing');
      expect(st.elapsed).toBeGreaterThan(2);
      expect(st.enemies).toBeGreaterThan(0);
      expect(st.hp).toBeGreaterThan(0);
      expect(inSolid, 'el jugador nunca queda dentro de un objeto sólido').toBe(0);
      expect(errors).toEqual([]);
    });
  }
});

// ---------------------------------------------------------------- 16 personajes y su habilidad
test.describe('Personajes y habilidades', () => {
  for (let i = 0; i < 16; i++) {
    test(`personaje #${i + 1}: juega y usa la habilidad con Espacio`, async ({ page }) => {
      const errors = watchErrors(page);
      await startRun(page, { charIndex: i, unlockAllChars: true });
      const ids = await T(page, 'T.charIds');
      expect(await T(page, 'T.char')).toBe(ids[i]);
      await hold(page, 'd', 400);
      // La habilidad arranca con enfriamiento; se espera a que esté lista.
      await page.waitForFunction(() => window.__svTest.skillCd <= 0, null, { timeout: 20_000 });
      await hold(page, ' ', 150); // se mantiene al menos un cuadro, como un jugador real
      await page.waitForFunction(() => window.__svTest.skillCd > 0, null, { timeout: 3_000 });
      expect(await T(page, 'T.state')).toBe('playing');
      expect(errors).toEqual([]);
    });
  }
});

// ---------------------------------------------------------------- Controles
test.describe('Controles', () => {
  test('teclado: WASD, flechas, pausa (P/Esc), subida de nivel (1) y sonido (M/N)', async ({ page }) => {
    const errors = watchErrors(page);
    await startRun(page);
    const pos = () => T(page, 'T.player');
    let a = await pos(); await hold(page, 'd', 500); let b = await pos(); expect(b.x).toBeGreaterThan(a.x + 5);
    a = b; await hold(page, 'ArrowLeft', 500); b = await pos(); expect(b.x).toBeLessThan(a.x - 5);
    a = b; await hold(page, 's', 500); b = await pos(); expect(b.y).toBeGreaterThan(a.y + 5);
    a = b; await hold(page, 'ArrowUp', 500); b = await pos(); expect(b.y).toBeLessThan(a.y - 5);

    await page.keyboard.press('p');
    expect(await T(page, 'T.state')).toBe('paused');
    await expect(page.locator('#pauseOverlay')).toBeVisible();
    await page.keyboard.press('Escape');
    expect(await T(page, 'T.state')).toBe('playing');

    await T(page, 'T.forceLevelUp()');
    await page.waitForFunction(() => window.__svTest.state === 'levelup');
    for (let i = 0; i < 6 && (await T(page, 'T.state')) === 'levelup'; i++) { await page.keyboard.press('1'); await wait(250); }
    expect(await T(page, 'T.state')).toBe('playing');
    expect(await T(page, 'T.level')).toBeGreaterThanOrEqual(2);

    await page.keyboard.press('m'); await page.keyboard.press('n'); await page.keyboard.press('m'); await page.keyboard.press('n');
    expect(errors).toEqual([]);
  });

  test('táctil (móvil): joystick mueve al personaje y el botón de habilidad funciona', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await startRun(page);
    expect(await T(page, 'T.coarse')).toBe(true);
    const box = await page.locator('#game').boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height * 0.6;
    const a = await T(page, 'T.player');
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 60, cy, { steps: 5 }); await wait(700); await page.mouse.up();
    const b = await T(page, 'T.player');
    expect(b.x).toBeGreaterThan(a.x + 5);
    await page.waitForFunction(() => window.__svTest.skillCd <= 0 && window.__svTest.btn.skill, null, { timeout: 20_000 });
    const sk = (await T(page, 'T.btn')).skill;
    const p = await viewToScreen(page, sk.x + sk.w / 2, sk.y + sk.h / 2);
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForFunction(() => window.__svTest.skillCd > 0, null, { timeout: 3_000 });
    expect(errors).toEqual([]);
    await ctx.close();
  });
});

// ---------------------------------------------------------------- Cámara subpíxel
test.describe('Cámara', () => {
  test('desplazamiento subpíxel suave y sin franjas en los bordes', async ({ page }) => {
    const errors = watchErrors(page);
    await startRun(page);
    await page.keyboard.down('d'); await page.keyboard.down('s');
    const samples = [];
    for (let i = 0; i < 30; i++) { await wait(40); samples.push(await T(page, 'T.getCam()')); }
    await page.keyboard.up('d'); await page.keyboard.up('s');
    for (const c of samples) { expect(c.fx).toBeGreaterThanOrEqual(0); expect(c.fx).toBeLessThan(1); expect(c.fy).toBeGreaterThanOrEqual(0); expect(c.fy).toBeLessThan(1); }
    const distinct = new Set(samples.map(c => c.fx.toFixed(3))).size;
    expect(distinct, 'la cámara usa posiciones fraccionarias').toBeGreaterThan(3);
    // El búfer interno es 1 píxel más grande: el borde derecho e inferior del canvas siempre queda cubierto.
    const edges = await page.evaluate(() => {
      const c = document.getElementById('game'), g = c.getContext('2d');
      const right = g.getImageData(c.width - 1, 0, 1, c.height).data, bottom = g.getImageData(0, c.height - 1, c.width, 1).data;
      let holes = 0; for (const d of [right, bottom]) for (let i = 3; i < d.length; i += 4) if (d[i] < 255) holes++;
      return holes;
    });
    expect(edges).toBe(0);
    expect(errors).toEqual([]);
  });
});

// ---------------------------------------------------------------- Botón FPS y HUD
test.describe('Botón FPS y HUD', () => {
  test('el botón FPS abre y cierra el panel de diagnóstico', async ({ page }) => {
    const errors = watchErrors(page);
    await startRun(page);
    await wait(500);
    const btn = (await T(page, 'T.btn')).fps;
    expect(btn.on).toBe(true);
    const p = await viewToScreen(page, btn.x + btn.w / 2, btn.y + btn.h / 2);
    await page.mouse.click(p.x, p.y);
    expect(await T(page, 'T.fpsVis')).toBe(true);
    await expect(page.locator('#fpsHud')).toBeVisible();
    await expect(page.locator('#fpsHud')).toContainText(/FPS \d+ AVG \d+ FRAME [\d.]+ms .* ENE \d+ PROJ \d+ PART \d+/);
    expect(await T(page, 'T.state')).toBe('playing');
    const q = await viewToScreen(page, btn.x + btn.w / 2, btn.y + btn.h / 2);
    await page.mouse.click(q.x, q.y);
    expect(await T(page, 'T.fpsVis')).toBe(false);
    await expect(page.locator('#fpsHud')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('pausa y sonido siguen respondiendo al clic junto al botón FPS', async ({ page }) => {
    await startRun(page);
    await wait(300);
    const b = await T(page, 'T.btn');
    const p = await viewToScreen(page, b.pause.x + b.pause.w / 2, b.pause.y + b.pause.h / 2);
    await page.mouse.click(p.x, p.y);
    expect(await T(page, 'T.state')).toBe('paused');
  });

  for (const vp of [{ w: 1920, h: 1080, fps: true }, { w: 1366, h: 768, fps: true }, { w: 844, h: 390, fps: false }, { w: 390, h: 844, fps: false }, { w: 320, h: 568, fps: false }]) {
    test(`HUD ${vp.w}x${vp.h}: se dibuja sin errores (botón FPS ${vp.fps ? 'visible' : 'oculto en táctil o pantalla angosta'})`, async ({ browser }) => {
      const mobile = vp.w < 900;
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, isMobile: mobile, hasTouch: mobile });
      const page = await ctx.newPage();
      const errors = watchErrors(page);
      await startRun(page, { map: 'ciudad' });
      await hold(page, 'd', 800);
      const st = await T(page, '({W:T.getW(),fps:T.btn.fps.on,skill:!!T.btn.skill})');
      expect(st.fps).toBe(vp.fps);
      expect(st.skill).toBe(true);
      await page.screenshot({ path: `test-results/hud-${vp.w}x${vp.h}.png` });
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }
});
