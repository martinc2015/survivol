const { test, expect } = require('@playwright/test');
const { chromium, openDeep, deep, api } = require('./helpers');

let browser, h, page;
test.beforeAll(async () => { browser = await chromium.launch(); h = await openDeep(browser); page = h.page; });
test.afterAll(async () => { await h.ctx.close(); await browser.close(); });

const EVOS = [
  ['spark', 'mecha'], ['dagger', 'pluma'], ['hoz', 'lente'], ['prisma', 'obsidiana'], ['rayo', 'espejo'],
  ['pulse', 'savia'], ['orb', 'corazon'], ['arco', 'pluma'], ['fuego', 'aceite'], ['espada', 'corazon'],
  ['zarza', 'savia'], ['luz', 'mecha'], ['craneo', 'botas'], ['frasco', 'aceite'], ['pico', 'corazon'],
];

test('Las 15 evoluciones se pueden elegir desde la interfaz real y luego atacan', async () => {
  test.setTimeout(240_000);
  const results = [];
  for (const [wid, pid] of EVOS) {
    await api(page, 'newRun', 'bosque');
    await deep(page, `__deep.stopSpawns(); enemies.length=0; __svTest.setInvincible(true);
      gear.w.length=0; gear.p.length=0; recalc();
      addWeapon('${wid}'); const w=gear.w[0]; w.lv=WMAX; w.evo=false; w.p=wparams(w); w.cd=0;
      gear.p.push({id:'${pid}',lv:1}); recalc(); stats.crit=0; stats.critMul=1;
      pendLv=1; openChoice();`);

    // La carta de evolución debe existir en el DOM y estar marcada como evo.
    await page.waitForTimeout(400);
    const ui = await page.evaluate(() => ({
      visible: !document.getElementById('lvlOverlay').classList.contains('hidden'),
      evoCards: [...document.querySelectorAll('#lvlCards .card.evo')].map(b => b.innerText.replace(/\s+/g, ' ').trim()),
      all: [...document.querySelectorAll('#lvlCards .card')].map(b => b.innerText.replace(/\s+/g, ' ').trim()),
      sigBefore: window.__svTest.gearSig,
    }));
    expect.soft(ui.visible, `${wid}: overlay de level-up no visible`).toBeTruthy();
    expect.soft(ui.evoCards.length, `${wid}: no aparece ninguna carta de evolución. Cartas: ${ui.all.join(' | ')}`).toBeGreaterThan(0);

    if (ui.evoCards.length) {
      await page.evaluate(() => { const b = document.querySelector('#lvlCards .card.evo'); b && b.click(); });
    } else {
      await api(page, 'forceLevelUp'); // fallback para no colgar la prueba
    }
    await page.waitForTimeout(300);

    const after = await page.evaluate(() => window.__deep.run(`({
      evo: gear.w[0].evo, id: gear.w[0].id, lv: gear.w[0].lv, name: WDEF[gear.w[0].id].evo.name,
      state: state, sig: __svTest.gearSig, p: gear.w[0].p
    })`));

    // Medición de daño posterior a la evolución
    await deep(page, `enemies.length=0; player.face=1; player.ax=1; player.ay=0; buildGrid();
      for(let i=0;i<16;i++){const a=i/16*TAU;const e=makeEnemy('moth',player.x+Math.cos(a)*35,player.y+Math.sin(a)*35);e.hp=e.maxHp=1e9;e.sp=0;e.dmg=0;enemies.push(e);}
      buildGrid();`);
    const dmg = await deep(page, `(()=>{for(let i=0;i<360;i++){for(const e of enemies)if(e.orbCd>0)e.orbCd-=1/60;weapons(1/60);} return enemies.reduce((s,e)=>s+Math.max(0,e.maxHp-e.hp),0)})()`);

    results.push({ wid, pid, uiCards: ui.evoCards, evo: after.evo, state: after.state, dmg, name: after.name, p: after.p });

    expect.soft(after.evo, `${wid}: el arma no quedó evolucionada`).toBe(true);
    expect.soft(after.id, `${wid}: el arma cambió de id tras evolucionar`).toBe(wid);
    expect.soft(after.state, `${wid}: el juego no volvió a 'playing' tras elegir la evolución`).toBe('playing');
    expect.soft(ui.sigBefore !== after.sig, `${wid}: gearSig no cambió`).toBeTruthy();
    expect.soft(dmg, `${wid}: la evolución no produce daño`).toBeGreaterThan(0);

    // Tras evolucionar, no debe volver a ofrecerse la misma evolución.
    await deep(page, `pendLv=1; openChoice();`);
    await page.waitForTimeout(350);
    const reoffered = await page.evaluate(w => window.__deep.run(`!!choice && choice.opts.some(o=>o.type==='evo'&&o.id==='${w}')`), wid);
    expect.soft(reoffered, `${wid}: la evolución se vuelve a ofrecer`).toBe(false);
    // Cerrar la elección pendiente
    await page.evaluate(() => { const b = document.querySelector('#skipBtn'); b && b.click(); });
    await page.waitForTimeout(100);
  }
  console.table(results.map(r => ({ arma: r.wid, pasivo: r.pid, evolucion: r.name, cartaUI: r.uiCards[0] ? 'sí' : 'NO', dmg6s: Math.round(r.dmg) })));
  console.log('EVO_RESULTS', JSON.stringify(results.map(r => ({ wid: r.wid, pid: r.pid, name: r.name, ui: !!r.uiCards.length, evo: r.evo, state: r.state, dmg6s: Math.round(r.dmg) })), null, 2));
});

test('Subida de nivel real: overlay, 3 cartas clicables y reanudación', async () => {
  await api(page, 'newRun', 'bosque');
  await deep(page, '__deep.stopSpawns(); __svTest.setInvincible(true); gear.w.length=0; gear.p.length=0; addWeapon("spark"); recalc();');
  await api(page, 'forceLevelUp');
  await page.waitForSelector('#lvlOverlay:not(.hidden)', { timeout: 5000 });
  const n = await page.locator('#lvlCards .card').count();
  expect(n).toBeGreaterThanOrEqual(2);
  expect(n).toBeLessThanOrEqual(3);
  await page.waitForTimeout(350);
  await page.locator('#lvlCards .card').first().click();
  await page.waitForTimeout(250);
  const st = await page.evaluate(() => window.__svTest.state);
  expect(st).toBe('playing');
  const sig = await page.evaluate(() => window.__svTest.gearSig);
  expect(sig.length).toBeGreaterThan(5);
});
