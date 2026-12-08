// Segunda etapa: correcciones (mercader, habilidades de Pesadilla, zonas y veneno, elixir, PWM, HUD angosto)
// y música MP3 del primer mapa. Usa los ganchos window.__svTest (solo con ?test=1).
const { test, expect } = require('@playwright/test');

const MAPS = ['bosque', 'desierto', 'selva', 'frondoso', 'encantado', 'ciudad', 'carcel', 'carretera', 'puerto', 'mina'];
const NIGHTMARE_CHARS = { circe: 16, cazador: 12, preso: 15, valentina: 12, capitan: 18, minero: 17 }; // id -> enfriamiento
const MUSIC = 'audio/music1.mp3';
const MUSIC2 = 'audio/music2.mp3';

const wait = ms => new Promise(r => setTimeout(r, ms));
function watchErrors(page) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return errors;
}
const T = (page, expr) => page.evaluate(`(()=>{const T=window.__svTest;return ${expr}})()`);
const click = (page, selector, index = 0) =>
  page.evaluate(([s, i]) => { const el = document.querySelectorAll(s)[i]; if (!el) throw new Error('no existe ' + s + '[' + i + ']'); el.click(); }, [selector, index]);

async function startRun(page, { base = '', map = 'bosque', diff = 'normal', charId = null, unlockAllChars = false } = {}) {
  await page.goto(`${base}/index-all.html?test=1`);
  await page.waitForFunction(() => !!window.__svTest);
  if (unlockAllChars) {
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
  await click(page, '#mapCards .mrow', await T(page, `T.mapIds.indexOf(${JSON.stringify(map)})`));
  await click(page, `#diffRow [data-d="${diff}"]`);
  await click(page, '#mapNextBtn');
  await expect(page.locator('#charOverlay')).toBeVisible();
  const ci = charId ? await T(page, `T.charIds.indexOf(${JSON.stringify(charId)})`) : 0;
  expect(ci).toBeGreaterThanOrEqual(0);
  await click(page, '#charCards .crow', ci);
  await click(page, '#startCharBtn');
  await page.waitForFunction(() => window.__svTest.state === 'playing');
  await T(page, 'T.setInvincible(true)');
}
async function hudToScreen(page, vx, vy) {
  return page.evaluate(([vx, vy]) => {
    const c = document.getElementById('game'), r = c.getBoundingClientRect(), PX = window.__svTest.getPX();
    return { x: r.left + vx * r.width * PX / c.width, y: r.top + vy * r.height * PX / c.height };
  }, [vx, vy]);
}
/** Gesto real del usuario (habilita el audio; el clic sintético de los menús no cuenta para el autoplay). */
async function userGesture(page) {
  await page.keyboard.press('Shift');
  await page.waitForFunction(() => window.__svTest.music.ac === 'running', null, { timeout: 5000 });
}

// ---------------------------------------------------------------- Mercader
test.describe('Mercader: siempre en un lugar transitable y alcanzable', () => {
  test('Carretera: siempre dentro del carril y alcanzable', async ({ page }) => {
    const errors = watchErrors(page);
    await startRun(page, { map: 'carretera' });
    for (const x of [0, 400, -700, 1500]) {
      await T(page, `T.teleport(${x},0)`); await wait(150);
      const r = await T(page, 'T.merchCheck(150)');
      expect(r, `x=${x}`).toEqual({ n: 150, solid: 0, outLane: 0, unreach: 0, far: 0 });
    }
    // Llegar hasta él abre la tienda.
    const m = await T(page, 'T.spawnMerch()');
    await T(page, `T.teleport(${m.x},${m.y})`);
    await page.waitForFunction(() => window.__svTest.shopOpen, null, { timeout: 4000 });
    expect(errors).toEqual([]);
  });

  test('Cárcel: nunca dentro de paredes y siempre alcanzable', async ({ page }) => {
    const errors = watchErrors(page);
    await startRun(page, { map: 'carcel' });
    let checked = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) {
      await page.keyboard.down(dx > 0 ? 'd' : dx < 0 ? 'a' : dy > 0 ? 's' : 'w');
      await wait(dx || dy ? 900 : 10);
      await page.keyboard.up(dx > 0 ? 'd' : dx < 0 ? 'a' : dy > 0 ? 's' : 'w');
      expect(await T(page, 'T.playerInSolid()')).toBe(false);
      const r = await T(page, 'T.merchCheck(120)');
      expect(r.solid, 'dentro de paredes').toBe(0);
      expect(r.unreach, 'inalcanzable').toBe(0);
      checked += r.n;
    }
    expect(checked).toBe(600);
    expect(errors).toEqual([]);
  });

  for (const map of MAPS.filter(m => m !== 'carretera' && m !== 'carcel')) {
    test(`${map}: ubicación transitable y alcanzable`, async ({ page }) => {
      await startRun(page, { map });
      const r = await T(page, 'T.merchCheck(80)');
      expect(r).toEqual({ n: 80, solid: 0, outLane: 0, unreach: 0, far: 0 });
    });
  }
});

// ---------------------------------------------------------------- Habilidades de Pesadilla
test.describe('Habilidades propias de los personajes de Pesadilla', () => {
  test('todos los personajes tienen su propia habilidad (ninguno cae en la de la farolera)', async ({ page }) => {
    await page.goto('/index-all.html?test=1');
    await page.waitForFunction(() => !!window.__svTest);
    const chars = await T(page, 'T.charIds'), skills = await T(page, 'T.skillIds');
    for (const c of chars) expect(skills, `habilidad de ${c}`).toContain(c);
  });

  for (const [id, cd] of Object.entries(NIGHTMARE_CHARS)) {
    test(`${id}: habilidad propia por teclado y por botón, con enfriamiento`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: true });
      const page = await ctx.newPage();
      const errors = watchErrors(page);
      await startRun(page, { map: 'bosque', charId: id, unlockAllChars: true });
      expect(await T(page, 'T.char')).toBe(id);
      expect(await T(page, 'T.skillId')).toBe(id);
      await page.waitForFunction(() => window.__svTest.skillCd === 0, null, { timeout: 9000 });
      await T(page, 'T.setProtections({hp:5,inv:0})');
      const before = await T(page, '({b:T.bulletsN,r:T.ringsN,buffs:T.buffs,p:T.protections})');
      // Teclado (Espacio).
      await page.keyboard.down(' '); await wait(150); await page.keyboard.up(' ');
      const after = await T(page, '({cd:T.skillCd,max:T.skillMax,b:T.bulletsN,r:T.ringsN,buffs:T.buffs,p:T.protections})');
      expect(after.max).toBe(cd);
      expect(after.cd).toBeGreaterThan(cd - 1);
      // Efecto característico de cada una.
      if (id === 'circe') { expect(after.buffs.dmg).toBeGreaterThan(0); expect(after.r).toBeGreaterThan(before.r); }
      if (id === 'cazador') expect(after.b - before.b).toBeGreaterThanOrEqual(9);
      if (id === 'preso') { expect(after.r).toBeGreaterThan(before.r); expect(after.p.inv).toBeGreaterThan(0); }
      if (id === 'valentina') { expect(after.buffs.spd).toBeGreaterThan(0); expect(after.p.inv).toBeGreaterThan(0.3); }
      if (id === 'capitan') expect(after.p.hp).toBeGreaterThan(before.p.hp);
      if (id === 'minero') expect(after.r).toBeGreaterThan(before.r);
      // Botón de habilidad (toque en pantalla).
      await T(page, 'T.resetSkillCd()'); await wait(80);
      const b = (await T(page, 'T.btn')).skill;
      const p = await hudToScreen(page, b.x + b.w / 2, b.y + b.h / 2);
      await page.touchscreen.tap(p.x, p.y);
      await page.waitForFunction(() => window.__svTest.skillCd > 0, null, { timeout: 3000 });
      expect(await T(page, 'T.skillId')).toBe(id);
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }
});

// ---------------------------------------------------------------- Zonas de terreno y veneno
async function enterZone(page, kind) {
  for (const [x, y] of [[900, 900], [-1100, 700], [1500, -1200], [-1700, -1500], [2600, 300], [300, 2600]]) {
    await T(page, `T.teleport(${x},${y})`); await wait(120);
    const z = await T(page, 'T.zoneInfo');
    const hit = z.list.find(q => q.k === kind);
    if (hit) { await T(page, `T.teleport(${hit.x},${hit.y})`); await page.waitForFunction(k => window.__svTest.zoneInfo.in === k, kind, { timeout: 3000 }); return hit; }
  }
  throw new Error('no se encontró una zona ' + kind);
}

test.describe('Zonas de terreno', () => {
  const ZK = { bosque: 'claro', desierto: 'arena', selva: 'veneno', frondoso: 'sombra' };
  for (const [map, kind] of Object.entries(ZK)) {
    test(`${map}: las zonas "${kind}" se generan y se activan`, async ({ page }) => {
      const errors = watchErrors(page);
      await startRun(page, { map });
      await enterZone(page, kind);
      const z = await T(page, 'T.zoneInfo');
      expect(z.kinds).toEqual([kind]);
      if (kind === 'arena') expect(z.speed).toBeCloseTo(0.55);
      if (kind === 'sombra') expect(z.cd).toBeCloseTo(1.35);
      if (kind === 'claro') {
        await T(page, 'T.setProtections({hp:3})'); await wait(1200);
        expect((await T(page, 'T.protections')).hp).toBeGreaterThan(3);
      }
      if (kind === 'veneno') {
        await T(page, 'T.setInvincible(false)');
        const hp0 = (await T(page, 'T.protections')).hp; await wait(1000);
        expect((await T(page, 'T.protections')).hp).toBeLessThan(hp0);
      }
      // Salir de la zona restablece los efectos.
      await T(page, 'T.teleport(0,0)'); await wait(200);
      const out = await T(page, 'T.zoneInfo');
      expect(out.in).toBe(null); expect(out.speed).toBe(1); expect(out.cd).toBe(1);
      expect(errors).toEqual([]);
    });
  }

  // Las Pesadillas usan las zonas que v1.370 les asignó (Object.assign(ZONE_K,...)).
  const NZ = { encantado: 'veneno', ciudad: 'sombra', carcel: 'arena', carretera: 'claro', puerto: 'arena', mina: 'sombra' };
  for (const [map, kind] of Object.entries(NZ)) {
    test(`${map}: genera solo zonas "${kind}"`, async ({ page }) => {
      const errors = watchErrors(page);
      await startRun(page, { map });
      let n = 0;
      for (const [x, y] of [[900, 900], [-1500, 700], [2600, -900]]) {
        await T(page, `T.teleport(${x},${y})`); await wait(120);
        const z = await T(page, 'T.zoneInfo'); n += z.n;
        for (const k of z.kinds) expect(k).toBe(kind);
      }
      expect(n, 'hay zonas alrededor').toBeGreaterThan(0);
      expect(errors).toEqual([]);
    });
  }
});

test.describe('Veneno: usa el sistema normal de daño', () => {
  test('respeta invulnerabilidad, escudo y revivir; derrota solo cuando corresponde', async ({ page }) => {
    const errors = watchErrors(page);
    await startRun(page, { map: 'selva' });
    await T(page, 'T.setInvincible(false)');
    // Invulnerabilidad temporal: no hay daño.
    await T(page, 'T.setProtections({hp:10,inv:1,shield:0,revive:0})'); await T(page, 'T.poison(3)');
    expect((await T(page, 'T.protections')).hp).toBe(10);
    // Daño normal no letal.
    await T(page, 'T.setProtections({hp:10,inv:0})'); await T(page, 'T.poison(3)');
    expect((await T(page, 'T.protections')).hp).toBeCloseTo(7);
    // Golpe letal con escudo: lo absorbe el escudo.
    await T(page, 'T.setProtections({hp:1,inv:0,shield:1,revive:0})'); await T(page, 'T.poison(5)');
    let p = await T(page, 'T.protections');
    expect(p.shield).toBe(0); expect(p.hp).toBe(1); expect(p.inv).toBeGreaterThan(0);
    expect(await T(page, 'T.state')).toBe('playing');
    // Golpe letal con revivir.
    await T(page, 'T.setProtections({hp:1,inv:0,shield:0,revive:1})'); await T(page, 'T.poison(5)');
    p = await T(page, 'T.protections');
    expect(p.revive).toBe(0); expect(p.hp).toBe(Math.ceil(p.maxHp * 0.5));
    expect(await T(page, 'T.state')).toBe('playing');
    // Sin protecciones: derrota.
    await T(page, 'T.setProtections({hp:1,inv:0,shield:0,revive:0})'); await T(page, 'T.poison(5)');
    expect(await T(page, 'T.state')).toBe('gameover');
    expect(errors).toEqual([]);
  });

  test('dentro del pantano, el escudo evita la muerte por veneno', async ({ page }) => {
    await startRun(page, { map: 'selva' });
    await enterZone(page, 'veneno');
    await T(page, 'T.setInvincible(false)');
    await T(page, 'T.setProtections({hp:0.05,inv:0,shield:1,revive:0})');
    await page.waitForFunction(() => window.__svTest.protections.shield === 0, null, { timeout: 4000 });
    expect(await T(page, 'T.state')).toBe('playing');
    expect((await T(page, 'T.protections')).shield).toBe(0);
  });
});

// ---------------------------------------------------------------- Elixir del mercader
test.describe('Mercader: elixir de poder', () => {
  test('sin efecto posible: no cobra, no cambia nada y no se ofrece', async ({ page }) => {
    const errors = watchErrors(page);
    await startRun(page);
    await T(page, 'T.maxOutGear()');
    expect(await T(page, 'T.elixirCan')).toBe(false);
    for (let i = 0; i < 25; i++) expect(await T(page, 'T.rollShop()')).not.toContain('mejora');
    await T(page, 'T.setCoins(100)');
    const sig = await T(page, 'T.gearSig');
    await T(page, "T.openShopWith('mejora')");
    await page.keyboard.press('1'); await wait(150);
    expect(await T(page, 'T.coins')).toBe(100);
    expect(await T(page, 'T.gearSig')).toBe(sig);
    expect(await T(page, 'T.shopOpen')).toBe(true);
    await expect(page.locator('#lvlOverlay')).toContainText('No tendría efecto ahora');
    expect(errors).toEqual([]);
  });

  test('con efecto: cobra el precio exacto y sube una mejora', async ({ page }) => {
    await startRun(page);
    expect(await T(page, 'T.elixirCan')).toBe(true);
    await T(page, 'T.setCoins(100)');
    const sig = await T(page, 'T.gearSig');
    const cost = await T(page, "T.openShopWith('mejora')");
    await page.keyboard.press('1'); await wait(150);
    expect(await T(page, 'T.coins')).toBe(100 - cost);
    expect(await T(page, 'T.gearSig')).not.toBe(sig);
  });

  test('sin monedas suficientes: no cobra ni aplica', async ({ page }) => {
    await startRun(page);
    await T(page, 'T.setCoins(1)');
    const sig = await T(page, 'T.gearSig');
    await T(page, "T.openShopWith('mejora')");
    await page.keyboard.press('1'); await wait(150);
    expect(await T(page, 'T.coins')).toBe(1);
    expect(await T(page, 'T.gearSig')).toBe(sig);
  });
});

// ---------------------------------------------------------------- Reinicio y HUD
test.describe('Reinicio de partida y HUD', () => {
  test('una partida nueva limpia la caché de agua del puerto (PWM)', async ({ page }) => {
    await startRun(page, { map: 'puerto' });
    await wait(400);
    expect(await T(page, 'T.pwmSize')).toBeGreaterThan(0);
    await T(page, 'T.finishRun(false)');
    await T(page, "T.newRun('bosque')");
    expect(await T(page, 'T.pwmSize')).toBe(0);
    await wait(300);
    expect(await T(page, 'T.pwmSize')).toBe(0);
    expect(await T(page, 'T.state')).toBe('playing');
  });

  for (const vp of [{ w: 320, h: 568 }, { w: 390, h: 844 }]) {
    test(`HUD angosto ${vp.w}x${vp.h}: el combo no se superpone con los contadores`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      const errors = watchErrors(page);
      await startRun(page, { map: 'bosque' });
      expect(await T(page, 'T.getW()')).toBeLessThan(260);
      await page.keyboard.press('p');
      expect(await T(page, 'T.state')).toBe('paused');
      await T(page, 'T.setCombo(0)'); await wait(120);
      const a = await T(page, 'T.hudSnap()');
      await T(page, 'T.setCombo(87)'); await wait(120);
      const b = await T(page, 'T.hudSnap()');
      // Contadores (muertes y monedas): píxeles del borde derecho en la franja superior, sin combo.
      const x0 = a.w - 50; let cMax = -1, kMin = 1e9, changed = 0;
      for (let y = 15; y < 45; y++) for (let x = x0; x < a.w; x++) if (a.a[y * a.w + x]) cMax = Math.max(cMax, y);
      for (let y = 0; y < a.h; y++) for (let x = x0; x < a.w; x++) { const i = y * a.w + x; if (b.a[i] !== a.a[i]) { changed++; kMin = Math.min(kMin, y); } }
      expect(cMax).toBeGreaterThan(15);
      expect(changed, 'el combo se dibuja').toBeGreaterThan(10);
      expect(kMin, 'el combo empieza debajo de los contadores').toBeGreaterThan(cMax);
      await page.screenshot({ path: `test-results/hud-combo-${vp.w}x${vp.h}.png` });
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }

  for (const vp of [{ w: 1280, h: 720 }, { w: 390, h: 844 }, { w: 844, h: 390 }]) {
    test(`index-all ${vp.w}x${vp.h}: el cartel MODO TEST no tapa el botón de habilidad`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, isMobile: vp.w < 900, hasTouch: vp.w < 900 });
      const page = await ctx.newPage();
      await startRun(page);
      await wait(200);
      const b = (await T(page, 'T.btn')).skill;
      const p0 = await hudToScreen(page, b.x, b.y), p1 = await hudToScreen(page, b.x + b.w, b.y + b.h);
      const r = await page.evaluate(() => { const el = [...document.querySelectorAll('div')].find(d => d.textContent === 'MODO TEST'); const q = el.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; });
      const overlap = !(r.r < p0.x || r.l > p1.x || r.b < p0.y || r.t > p1.y);
      expect(overlap).toBe(false);
      await ctx.close();
    });
  }

  test('el HUD no tiembla con la cámara subpíxel', async ({ page }) => {
    await startRun(page);
    await page.keyboard.down('d'); await page.keyboard.down('s');
    const snaps = [];
    for (let i = 0; i < 8; i++) { await wait(60); snaps.push(await page.evaluate(() => { const s = window.__svTest.hudSnap(), c = window.__svTest.getCam(); let h = 0; for (let y = 0; y < 14; y++) for (let x = 0; x < 60; x++) h = (h * 31 + s.a[y * s.w + x]) >>> 0; return { h, fx: c.fx }; })); }
    await page.keyboard.up('d'); await page.keyboard.up('s');
    // La barra de vida (esquina superior izquierda) queda en los mismos píxeles aunque la cámara se mueva en fracciones.
    expect(new Set(snaps.map(s => s.fx.toFixed(2))).size).toBeGreaterThan(2);
    expect(new Set(snaps.map(s => s.h)).size).toBe(1);
  });
});

// ---------------------------------------------------------------- Música del nivel 1
test.describe('Música MP3 del primer mapa', () => {
  test('el archivo existe como MP3 externo y no está incrustado en el HTML', async ({ request }) => {
    const r = await request.get('/' + MUSIC);
    expect(r.status()).toBe(200);
    expect(r.headers()['content-type']).toContain('audio/mpeg');
    const body = await r.body();
    expect(body.length).toBeGreaterThan(100000);
    expect(body.slice(0, 3).toString()).toBe('ID3');
    for (const f of ['/index.html', '/index-all.html']) {
      const html = await (await request.get(f)).text();
      expect(html).toContain("file:'" + MUSIC + "'");
      expect(html).not.toMatch(/data:audio\/mpeg;base64/);
    }
  });

  test('no arranca sin interacción del usuario (autoplay)', async ({ page }) => {
    await page.goto('/index-all.html?test=1');
    await page.waitForFunction(() => !!window.__svTest);
    await wait(500);
    const m = await T(page, 'T.music');
    expect(m.created).toBe(0);
    expect(m.paused).toBe(true);
  });

  test('bosque: suena en loop, un solo reproductor, sin el secuenciador encima', async ({ page }) => {
    const errors = watchErrors(page);
    await startRun(page, { map: 'bosque' });
    await userGesture(page);
    await page.waitForFunction(() => { const m = window.__svTest.music; return !m.paused && m.time > 0.2; }, null, { timeout: 10000 });
    const m1 = await T(page, 'T.music');
    expect(m1.theme).toBe('bosque');
    expect(m1.file).toBe(MUSIC);
    expect(m1.src).toBe(MUSIC);
    expect(m1.loop).toBe(true);
    expect(m1.created).toBe(1);
    expect(m1.error).toBe(0);
    expect(m1.duration).toBeGreaterThan(5);
    expect(m1.routed).toBe(true);
    await wait(800);
    const m2 = await T(page, 'T.music');
    expect(m2.time).toBeGreaterThan(m1.time);
    expect(m2.synthSteps, 'el secuenciador no toca mientras suena el MP3').toBe(m1.synthSteps);
    expect(m2.created).toBe(1);
    expect(m2.plays, 'no se vuelve a llamar a play mientras suena').toBe(m1.plays);
    expect(errors).toEqual([]);
  });

  test('respeta el volumen de música, el silencio y el interruptor de música', async ({ page }) => {
    await startRun(page, { map: 'bosque' });
    await userGesture(page);
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 10000 });
    // El MP3 suena al 50 % del volumen de música (antes 0,75 con volumen 100 %; ahora 0,375).
    let v = await T(page, 'T.music');
    expect(v.fileVol).toBe(0.5);
    expect(v.target).toBeCloseTo(0.375);
    await page.waitForFunction(() => Math.abs(window.__svTest.music.gain - 0.375) < 0.01, null, { timeout: 3000 });
    // El control de volumen de Configuración sigue mandando, siempre con el factor 0,5 (aplicado una sola vez).
    await T(page, 'T.setMusicVol(0.4)'); await wait(100);
    expect((await T(page, 'T.music')).target).toBeCloseTo(0.75 * 0.4 * 0.5);
    await T(page, 'T.setMusicVol(0)'); await wait(100);
    expect((await T(page, 'T.music')).target).toBe(0);
    await T(page, 'T.setMusicVol(1)'); await wait(100);
    expect((await T(page, 'T.music')).target).toBeCloseTo(0.375);
    // Silencio general (M): pausa el MP3 sin perder la posición.
    await page.keyboard.press('m'); await wait(150);
    let m = await T(page, 'T.music');
    expect(m.muted).toBe(true); expect(m.paused).toBe(true);
    const t0 = m.time;
    await page.keyboard.press('m');
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 5000 });
    expect((await T(page, 'T.music')).time).toBeGreaterThanOrEqual(t0);
    // Interruptor de música (N).
    await page.keyboard.press('n'); await wait(150);
    m = await T(page, 'T.music');
    expect(m.on).toBe(false); expect(m.paused).toBe(true);
    await page.keyboard.press('n');
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 5000 });
    expect((await T(page, 'T.music')).created).toBe(1);
  });

  test('pausa, reanudación y final de partida', async ({ page }) => {
    await startRun(page, { map: 'bosque' });
    await userGesture(page);
    await page.waitForFunction(() => window.__svTest.music.time > 0.5, null, { timeout: 10000 });
    await page.keyboard.press('p'); await wait(150);
    let m = await T(page, 'T.music');
    expect(await T(page, 'T.state')).toBe('paused');
    expect(m.paused).toBe(true);
    const t0 = m.time;
    await wait(400);
    expect((await T(page, 'T.music')).time).toBeCloseTo(t0, 1);
    await page.keyboard.press('p');
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 5000 });
    expect((await T(page, 'T.music')).time).toBeGreaterThanOrEqual(t0);
    // Final de partida: se detiene y vuelve al principio.
    await T(page, 'T.finishRun(false)'); await wait(200);
    m = await T(page, 'T.music');
    expect(m.paused).toBe(true);
    expect(m.time).toBeLessThan(0.05);
    // Nueva partida en el bosque: vuelve a sonar con el mismo reproductor.
    await T(page, "T.newRun('bosque')");
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 5000 });
    m = await T(page, 'T.music');
    expect(m.created).toBe(1);
  });

  test('bucle real: al terminar vuelve al inicio solo, dos ciclos seguidos, sin reproductores nuevos', async ({ page }) => {
    const errors = watchErrors(page);
    await startRun(page, { map: 'bosque' });
    await userGesture(page);
    await page.waitForFunction(() => { const m = window.__svTest.music; return !m.paused && m.time > 0.3; }, null, { timeout: 10000 });
    const base = await T(page, 'T.music');
    expect(base.duration).toBeGreaterThan(30);
    // La pista se reproduce entera, acelerada ×16 (91 s ≈ 6 s por vuelta), y debe volver sola al principio
    // al menos dos veces: sin clics, sin nuevas llamadas a play, sin reproductores nuevos y sin quedar en pausa.
    await T(page, 'T.musicRate(16)');
    let last = (await T(page, 'T.music')).time, wraps = 0;
    const t0 = Date.now();
    while (wraps < 2 && Date.now() - t0 < 40000) {
      await wait(100);
      const m = await T(page, 'T.music');
      expect(m.paused, 'nunca queda en pausa').toBe(false);
      if (m.time + 5 < last) {
        wraps++;
        expect(m.time, `vuelta ${wraps}: arranca desde el principio`).toBeLessThan(5);
        expect(m.created, `vuelta ${wraps}: un solo reproductor`).toBe(1);
        expect(m.plays, `vuelta ${wraps}: no hizo falta volver a darle play`).toBe(base.plays);
        expect(m.ended, `vuelta ${wraps}: el elemento repite solo (sin evento ended)`).toBe(0);
      }
      last = m.time;
    }
    expect(wraps, 'dos ciclos completos seguidos').toBe(2);
    await T(page, 'T.musicRate(1)');
    const t1 = (await T(page, 'T.music')).time; await wait(400);
    expect((await T(page, 'T.music')).time).toBeGreaterThan(t1);
    expect(errors).toEqual([]);
  });

  test('cada partida en el Bosque arranca la pista desde el principio', async ({ page }) => {
    await startRun(page, { map: 'bosque' });
    await userGesture(page);
    await page.waitForFunction(() => window.__svTest.music.time > 1.5, null, { timeout: 10000 });
    await T(page, "T.newRun('bosque')");
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 5000 });
    const m = await T(page, 'T.music');
    expect(m.time).toBeLessThan(1);
    expect(m.created).toBe(1);
  });

  test('las otras músicas y los efectos mantienen su volumen original', async ({ page }) => {
    await startRun(page, { map: 'selva' });
    await userGesture(page);
    await wait(300);
    const m = await T(page, 'T.music');
    expect(m.fileVol).toBe(null);
    expect(m.busTarget, 'música sintetizada: 0,75 × volumen de música').toBeCloseTo(0.75);
    expect(m.sfxVol, 'efectos: volumen de efectos sin cambios').toBe(1);
  });

  test('cambio de mapa: se detiene el MP3 y suena la música propia del otro mapa', async ({ page }) => {
    await startRun(page, { map: 'bosque' });
    await userGesture(page);
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 10000 });
    await T(page, 'T.finishRun(true)');
    await T(page, "T.musicTheme('menu')");
    // Selva y Frondoso también tienen MP3 propio (music3/music4): se prueba con un mapa de música sintetizada.
    await T(page, "T.newRun('encantado')"); await T(page, "T.musicTheme('encantado')");
    const s0 = (await T(page, 'T.music')).synthSteps; await wait(700);
    const m = await T(page, 'T.music');
    expect(m.theme).toBe('encantado'); expect(m.file).toBe(null);
    expect(m.paused, 'el MP3 queda detenido').toBe(true);
    expect(m.time).toBeLessThan(0.05);
    expect(m.synthSteps, 'la música del bosque encantado suena').toBeGreaterThan(s0);
  });

  test('las pistas anteriores siguen sonando en los demás mapas y en el menú', async ({ page }) => {
    await startRun(page, { map: 'desierto' });
    await userGesture(page);
    // Mapas con MP3 propio: bosque (music1), desierto (music2), selva (music3) y frondoso (music4).
    const MP3_MAPS = ['bosque', 'desierto', 'selva', 'frondoso'];
    for (const id of ['menu', ...MAPS.filter(m => !MP3_MAPS.includes(m))]) {
      await T(page, `T.musicTheme(${JSON.stringify(id)})`);
      const s0 = (await T(page, 'T.music')).synthSteps; await wait(450);
      const m = await T(page, 'T.music');
      expect(m.theme).toBe(id); expect(m.file).toBe(null); expect(m.paused).toBe(true);
      expect(m.synthSteps, `tema ${id}`).toBeGreaterThan(s0);
    }
    // Y al volver al bosque, solo el MP3.
    await T(page, "T.musicTheme('bosque')");
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 5000 });
    const s1 = (await T(page, 'T.music')).synthSteps; await wait(450);
    expect((await T(page, 'T.music')).synthSteps).toBe(s1);
  });

  test('funciona desde una subcarpeta como GitHub Pages (/survivol/)', async ({ page }) => {
    const errors = watchErrors(page);
    const failed = [];
    page.on('response', r => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()); });
    // Simula GitHub Pages (https://<usuario>.github.io/survivol/): /survivol/<archivo> se sirve desde la raíz del repo.
    await page.route('**/survivol/**', async route => {
      const u = new URL(route.request().url());
      const r = await page.request.get(u.pathname.slice('/survivol'.length) + u.search);
      await route.fulfill({ response: r });
    });
    await startRun(page, { base: '/survivol', map: 'bosque' });
    await userGesture(page);
    await page.waitForFunction(() => { const m = window.__svTest.music; return !m.paused && m.time > 0.2; }, null, { timeout: 10000 });
    const abs = await page.evaluate(() => new URL('audio/music1.mp3', location.href).pathname);
    expect(abs).toBe('/survivol/audio/music1.mp3');
    expect(failed).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test.describe('Música MP3 del segundo mapa', () => {
  test('el archivo existe como MP3 externo y está referenciado en ambas páginas', async ({ request }) => {
    const r = await request.get('/' + MUSIC2);
    expect(r.status()).toBe(200);
    expect(r.headers()['content-type']).toContain('audio/mpeg');
    const body = await r.body();
    expect(body.length).toBeGreaterThan(100000);
    expect(body.slice(0, 3).toString()).toBe('ID3');
    for (const f of ['/index.html', '/index-all.html']) {
      const html = await (await request.get(f)).text();
      expect(html).toContain("file:'" + MUSIC2 + "'");
    }
  });

  test('desierto: arranca solo, en loop y sin el secuenciador encima', async ({ page }) => {
    const errors = watchErrors(page);
    await startRun(page, { map: 'desierto' });
    await userGesture(page);
    await page.waitForFunction(() => { const m = window.__svTest.music; return !m.paused && m.time > 0.2; }, null, { timeout: 10000 });
    const m1 = await T(page, 'T.music');
    expect(m1.theme).toBe('desierto');
    expect(m1.file).toBe(MUSIC2);
    expect(m1.src).toBe(MUSIC2);
    expect(m1.loop).toBe(true);
    expect(m1.created).toBe(1);
    expect(m1.error).toBe(0);
    expect(m1.duration).toBeGreaterThan(5);
    expect(m1.paused).toBe(false);
    expect(m1.routed).toBe(true);
    await wait(800);
    const m2 = await T(page, 'T.music');
    expect(m2.time).toBeGreaterThan(m1.time);
    expect(m2.synthSteps, 'el secuenciador no toca mientras suena el MP3').toBe(m1.synthSteps);
    expect(m2.created).toBe(1);
    expect(m2.plays, 'no se vuelve a llamar a play mientras suena').toBe(m1.plays);
    expect(errors).toEqual([]);
  });

  test('desierto: respeta volumen, silencio, pausa y final de partida', async ({ page }) => {
    await startRun(page, { map: 'desierto' });
    await userGesture(page);
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 10000 });
    // Sin fileVol propio: usa el volumen de música configurado (0,75 por defecto).
    let m = await T(page, 'T.music');
    expect(m.fileVol).toBe(null);
    expect(m.target).toBeCloseTo(0.75);
    await T(page, 'T.setMusicVol(0.4)'); await wait(100);
    expect((await T(page, 'T.music')).target).toBeCloseTo(0.75 * 0.4);
    await T(page, 'T.setMusicVol(1)'); await wait(100);
    expect((await T(page, 'T.music')).target).toBeCloseTo(0.75);
    // Silencio general (M): pausa el MP3.
    await page.keyboard.press('m'); await wait(150);
    m = await T(page, 'T.music');
    expect(m.muted).toBe(true); expect(m.paused).toBe(true);
    await page.keyboard.press('m');
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 5000 });
    // Pausa del juego (P): pausa y reanuda el MP3.
    await page.keyboard.press('p'); await wait(150);
    expect((await T(page, 'T.music')).paused).toBe(true);
    await page.keyboard.press('p');
    await page.waitForFunction(() => !window.__svTest.music.paused, null, { timeout: 5000 });
    // Final de partida: se detiene y rebobina.
    await T(page, 'T.finishRun(false)'); await wait(200);
    m = await T(page, 'T.music');
    expect(m.paused).toBe(true);
    expect(m.time).toBeLessThan(0.05);
  });
});

test.describe('Desbloqueo del segundo mapa', () => {
  test('se desbloquea al terminar la primera partida, aunque se pierda, y queda guardado', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/index.html?test=1');
    await page.waitForFunction(() => !!window.__svTest);
    await click(page, '#coverPlay');
    await expect(page.locator('#mapOverlay')).toBeVisible();
    const cards = page.locator('#mapCards .mrow');
    const desierto = cards.nth(1), selva = cards.nth(2);
    expect(await desierto.getAttribute('class'), 'antes de jugar está bloqueado').toContain('lockmap');
    expect(await selva.getAttribute('class')).toContain('lockmap');
    // Primera partida en el Bosque, perdiendo.
    await cards.nth(0).click();
    await click(page, '#diffRow [data-d="normal"]');
    await click(page, '#mapNextBtn');
    await expect(page.locator('#charOverlay')).toBeVisible();
    await click(page, '#charCards .crow', 0);
    await click(page, '#startCharBtn');
    await page.waitForFunction(() => window.__svTest.state === 'playing');
    await T(page, 'T.finishRun(false)');
    await page.waitForFunction(() => window.__svTest.state === 'gameover');
    // Recarga: el desbloqueo es permanente (guardado en localStorage).
    await page.reload();
    await page.waitForFunction(() => !!window.__svTest);
    await click(page, '#coverPlay');
    await expect(page.locator('#mapOverlay')).toBeVisible();
    expect(await desierto.getAttribute('class'), 'tras terminar el primero queda desbloqueado').not.toContain('lockmap');
    expect(await selva.getAttribute('class'), 'el tercero sigue bloqueado').toContain('lockmap');
    // El segundo mapa se puede jugar en cualquiera de las tres dificultades.
    await desierto.click();
    expect(await page.locator('#diffRow .dbtn.lock').count()).toBe(0);
    expect(await page.locator('#mapNextBtn').isEnabled()).toBe(true);
    await click(page, '#mapNextBtn');
    await expect(page.locator('#charOverlay')).toBeVisible();
    await click(page, '#charCards .crow', 0);
    await click(page, '#startCharBtn');
    await page.waitForFunction(() => window.__svTest.state === 'playing');
    expect(await T(page, 'T.map')).toBe('desierto');
    expect(errors).toEqual([]);
  });
});
