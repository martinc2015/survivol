// 09 — Audio: archivos, tema por mapa, reproducción real con gesto, mute persistente y fallback sintetizado.
const { test, expect } = require('@playwright/test');
const { chromium, openDeep, BASE } = require('./helpers');

async function bootDeep(browser) {
  const h = await openDeep(browser);
  h.info = () => h.page.evaluate(() => window.__svTest.music);
  return h;
}

test.describe('Audio', () => {
  test('Los MP3 existen, se sirven y tienen tamaño real', async () => {
    const browser = await chromium.launch();
    const h = await bootDeep(browser);
    for (const f of ['audio/music1.mp3', 'audio/music2.mp3', 'audio/music3.mp3', 'audio/music4.mp3']) {
      const r = await h.ctx.request.get(`${BASE}/${f}`);
      expect(r.status(), f).toBe(200);
      expect(r.headers()['content-type']).toContain('audio/mpeg');
      const body = await r.body();
      expect(body.length, f).toBeGreaterThan(1_000_000);
    }
    await h.ctx.close(); await browser.close();
  });

  test('Tema por mapa: bosque→music1 (50%), desierto→music2, selva→music3, frondoso→music4, sintetizados sin archivo', async () => {
    const browser = await chromium.launch();
    const h = await bootDeep(browser);
    const page = h.page;
    const themes = await page.evaluate(() => {
      const ids = ['menu', 'bosque', 'desierto', 'selva', 'frondoso', 'encantado', 'ciudad', 'carcel', 'carretera', 'puerto', 'mina'];
      const out = {};
      for (const id of ids) {
        window.__svTest.musicTheme(id);
        const m = window.__svTest.music;
        out[id] = { file: m.file, vol: m.fileVol, theme: m.theme };
      }
      return out;
    });
    console.log('THEMES', JSON.stringify(themes));
    expect(themes.bosque).toEqual({ file: 'audio/music1.mp3', vol: 0.5, theme: 'bosque' });
    expect(themes.desierto.file).toBe('audio/music2.mp3');
    expect(themes.desierto.vol).toBeNull();
    expect(themes.selva.file).toBe('audio/music3.mp3');
    expect(themes.selva.vol).toBeNull();
    expect(themes.frondoso.file).toBe('audio/music4.mp3');
    expect(themes.frondoso.vol).toBeNull();
    for (const id of ['menu', 'encantado', 'ciudad', 'carcel', 'carretera', 'puerto', 'mina']) {
      expect(themes[id].file, `${id} debe ser sintetizado`).toBeNull();
    }
    await h.ctx.close(); await browser.close();
  });

  test('Reproducción real: music1 suena al abrir el mapa y se pausa al silenciar', async () => {
    const browser = await chromium.launch();
    const h = await bootDeep(browser);
    const page = h.page;
    await page.click('#coverPlay'); // gesto real: habilita WebAudio
    await page.waitForSelector('#mapOverlay:not(.hidden)');
    await page.waitForTimeout(1200);
    const playing = await h.info();
    console.log('PLAYING', JSON.stringify(playing));
    expect(playing.ac).toBe('running');
    expect(playing.theme).toBe('bosque');
    expect(playing.src).toContain('audio/music1.mp3');
    expect(playing.loop).toBe(true);
    expect(playing.routed).toBe(true);
    expect(playing.error).toBe(0);
    expect(playing.duration).toBeGreaterThan(10);
    expect(playing.time).toBeGreaterThan(0.3);
    expect(playing.paused).toBe(false);
    expect(playing.target).toBeGreaterThan(0);

    await page.keyboard.press('n');
    await page.waitForTimeout(500);
    const muted = await h.info();
    const ls = await page.evaluate(() => localStorage.getItem('sombras-musica'));
    console.log('MUSIC-OFF', JSON.stringify({ on: muted.on, paused: muted.paused, target: muted.target, ls }));
    expect(muted.on).toBe(false);
    expect(ls).toBe('0');
    expect(muted.paused).toBe(true);
    // fileSync no recalcula FM.target cuando no debe sonar (solo pausa); el silencio real es el pause.

    await page.keyboard.press('n');
    await page.waitForTimeout(700);
    const on = await h.info();
    console.log('MUSIC-ON', JSON.stringify({ on: on.on, paused: on.paused, ls: await page.evaluate(() => localStorage.getItem('sombras-musica')) }));
    expect(on.on).toBe(true);
    expect(on.paused).toBe(false);
    expect(h.errors).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('Cambio bosque→desierto→selva→frondoso→encantado en partida: MP3 1..4 y sintetizador', async () => {
    const browser = await chromium.launch();
    const h = await bootDeep(browser);
    const page = h.page;
    await page.click('#coverPlay');
    await page.waitForSelector('#mapOverlay:not(.hidden)');
    await page.click('#mapNextBtn');
    await page.waitForSelector('#charOverlay:not(.hidden)');
    await page.click('#startCharBtn');
    await page.waitForFunction(() => { const m = window.__svTest.music; return m.theme === 'bosque' && m.ready >= 3 && m.time > 0.15; });
    const bosque = await h.info();
    await page.evaluate(() => window.__svTest.musicTheme('desierto'));
    await page.waitForFunction(() => { const m = window.__svTest.music; return m.theme === 'desierto' && m.ready >= 3 && m.time > 0.15; });
    const desierto = await h.info();
    await page.evaluate(() => window.__svTest.musicTheme('selva'));
    await page.waitForFunction(() => { const m = window.__svTest.music; return m.theme === 'selva' && m.ready >= 3 && m.time > 0.15; });
    const selva = await h.info();
    await page.evaluate(() => window.__svTest.musicTheme('frondoso'));
    await page.waitForFunction(() => { const m = window.__svTest.music; return m.theme === 'frondoso' && m.ready >= 3 && m.time > 0.15; });
    const frondoso = await h.info();
    await page.evaluate(() => window.__svTest.musicTheme('encantado'));
    await page.waitForTimeout(1200);
    const encantado = await h.info();
    console.log('SWITCH', JSON.stringify({
      bosque: [bosque.file, bosque.src, bosque.paused, bosque.ready, bosque.error],
      desierto: [desierto.file, desierto.src, desierto.paused, desierto.ready, desierto.error],
      selva: [selva.file, selva.src, selva.paused, selva.ready, selva.error],
      frondoso: [frondoso.file, frondoso.src, frondoso.paused, frondoso.ready, frondoso.error],
      encantado: [encantado.file, encantado.paused, encantado.synthSteps],
    }));
    expect(bosque.file).toBe('audio/music1.mp3');
    expect(bosque.paused).toBe(false);
    expect(desierto.file).toBe('audio/music2.mp3');
    expect(desierto.src).toContain('audio/music2.mp3');
    expect(desierto.paused).toBe(false);
    expect(selva.file).toBe('audio/music3.mp3');
    expect(selva.src).toContain('audio/music3.mp3');
    expect(selva.paused).toBe(false);
    expect(selva.error).toBe(0);
    expect(selva.ready).toBeGreaterThanOrEqual(3);
    expect(frondoso.file).toBe('audio/music4.mp3');
    expect(frondoso.src).toContain('audio/music4.mp3');
    expect(frondoso.paused).toBe(false);
    expect(frondoso.error).toBe(0);
    expect(frondoso.ready).toBeGreaterThanOrEqual(3);
    expect(encantado.file).toBeNull();
    expect(encantado.paused).toBe(true); // el MP3 se detiene al pasar a un tema sintetizado
    expect(encantado.synthSteps).toBeGreaterThan(0);
    // Al cambiar FM.el.src en caliente sin Range en server.js, Chromium puede abortar la descarga previa (ERR_ABORTED).
    expect(h.errors.filter(e => !/audio\/music\d+\.mp3 net::ERR_ABORTED/.test(e))).toEqual([]);
    await h.ctx.close(); await browser.close();
  });

  test('El mute de música persiste tras recargar', async () => {
    const browser = await chromium.launch();
    const h = await bootDeep(browser);
    const page = h.page;
    await page.keyboard.press('n');
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => localStorage.getItem('sombras-musica'))).toBe('0');
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => !!window.__svTest);
    const info = await page.evaluate(() => window.__svTest.music);
    console.log('PERSIST-MUTE', JSON.stringify({ on: info.on, theme: info.theme }));
    expect(info.on).toBe(false);
    await h.ctx.close(); await browser.close();
  });
});
