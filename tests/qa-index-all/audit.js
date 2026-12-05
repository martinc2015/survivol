// Full QA audit runner for index-all.html (isolated; never touches game files).
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { Audit, BASE, openPage, api, deep, snap, shot, assert } = require('./lib');

const INV = require('./inventory.json');
const WMAX = 8;

const SEV = { CRIT: 'CRÍTICO', HIGH: 'ALTO', MED: 'MEDIO', LOW: 'BAJO', IMP: 'MEJORA' };

async function startRun(page, { map = 'bosque', diff = 'normal', char = 'farolera', inv = true } = {}) {
  await deep(page, `selectedMap=${JSON.stringify(map)};selectedDiff=${JSON.stringify(diff)};selectedChar=${JSON.stringify(char)};startGame();if(player)player._testInv=${inv ? 'true' : 'false'};`);
  await page.waitForTimeout(900);
}

async function frames(page, n, dt = 1 / 60) {
  return deep(page, `for(var i=0;i<${n};i++){update(${dt})};1`);
}

(async () => {
  const audit = new Audit();
  const browser = await chromium.launch({ headless: true });
  const { ctx, page, logs, status } = await openPage(browser, audit, { settle: 400 });
  const errs = logs; // live reference

  const clean = (label) => {
    const bad = [...errs.pageerror, ...errs.console, ...errs.requestfailed];
    if (bad.length) audit.note(`[${label}] consola/red: ${bad.slice(0, 6).join(' || ')}`);
    return bad;
  };

  // ============ A. ARRANQUE Y ENTORNO ============
  await audit.check('BOOT-01', 'El documento carga con HTTP 200', 'Arranque', () => {
    assert(status === 200, 'status ' + status);
    return 'HTTP ' + status;
  });
  await audit.check('BOOT-02', 'El título identifica el build de prueba', 'Arranque', async () => {
    const t = await page.title();
    assert(t.includes('[TEST]'), 'título: ' + t);
    return t;
  });
  await audit.check('BOOT-03', 'El canvas se inicializa con tamaño de juego', 'Arranque', async () => {
    const c = await page.evaluate(() => ({ w: game.width, h: game.height, cw: game.clientWidth, ch: game.clientHeight }));
    assert(c.w > 0 && c.h > 0, JSON.stringify(c));
    return JSON.stringify(c);
  });
  await audit.check('BOOT-04', 'La API de pruebas y el hook profundo están disponibles', 'Arranque', async () => {
    const ok = await page.evaluate(() => !!(window.__svTest && window.__deep));
    assert(ok, 'faltan hooks');
    return 'ok';
  });
  await audit.check('BOOT-05', 'Sin errores de JavaScript al cargar', 'Arranque', () => {
    assert(errs.pageerror.length === 0, errs.pageerror.slice(0, 3).join(' | '));
    return '0 pageerror';
  });
  await audit.check('BOOT-06', 'Sin peticiones de red fallidas al cargar', 'Arranque', () => {
    assert(errs.requestfailed.length === 0, errs.requestfailed.slice(0, 3).join(' | '));
    return '0 requestfailed';
  });
  await audit.check('BOOT-07', 'Usa la clave de guardado aislada de TEST', 'Persistencia', async () => {
    const k = await deep(page, 'META_KEY');
    assert(k === 'sombras-meta-TEST', k);
    return k;
  });
  await audit.check('BOOT-08', 'Banco forzado a >= 99999 monedas', 'Persistencia', async () => {
    const b = await deep(page, 'meta.bank');
    assert(b >= 99999, 'bank=' + b);
    return 'bank=' + b;
  });
  await audit.check('BOOT-09', 'Los 16 personajes están desbloqueados', 'Persistencia', async () => {
    const missing = await deep(page, 'CHARS.filter(function(c){return !meta.chars[c.id]}).map(function(c){return c.id})');
    assert(missing.length === 0, 'bloqueados: ' + missing.join(','));
    return '16/16 desbloqueados';
  });
  await audit.check('BOOT-10', 'El build incluye el sello MODO TEST', 'Arranque', async () => {
    const txt = await page.evaluate(() => document.body.innerText.includes('MODO TEST'));
    assert(txt, 'no se encontró sello de test');
    return 'presente';
  });
  await audit.check('BOOT-11', 'El inventario vivo coincide con lo extraído', 'Inventario', async () => {
    const n = await deep(page, '({maps:MAPS.length,chars:CHARS.length,w:Object.keys(WDEF).length,p:Object.keys(PDEF).length,a:ACHS.length})');
    assert(n.maps === 10 && n.chars === 16 && n.w === 15 && n.p === 11, JSON.stringify(n));
    return JSON.stringify(n);
  });

  // ============ B. MENÚS ============
  await audit.check('MENU-01', 'La portada se muestra al inicio', 'Menús', async () => {
    const o = await page.evaluate(() => __svTest.overlays);
    assert(o.coverOverlay === true, JSON.stringify(o));
    return 'cover visible';
  });
  await audit.check('MENU-02', 'Jugar abre la selección de mapas', 'Menús', async () => {
    await page.click('#coverPlay');
    await page.waitForTimeout(250);
    const o = await page.evaluate(() => __svTest.overlays);
    assert(o.mapOverlay === true, JSON.stringify(o));
    return 'mapOverlay visible';
  });
  await audit.check('MENU-03', 'La selección lista los 10 mapas', 'Menús', async () => {
    const n = await page.locator('#mapCards .mrow').count();
    assert(n === 10, 'cards=' + n);
    return '10 mapas';
  });
  await audit.check('MENU-04', 'La pestaña Objetos renderiza 26 ítems', 'Menús', async () => {
    await page.click('#tabItems');
    await page.waitForTimeout(200);
    const n = await page.locator('#mapCards .tile').count();
    assert(n === 26, 'tiles=' + n);
    return n + ' ítems';
  });
  await audit.check('MENU-05', 'La pestaña Logros renderiza 99 logros', 'Menús', async () => {
    await page.click('#tabAch');
    await page.waitForTimeout(200);
    const n = await page.locator('#mapCards .crow').count();
    assert(n === 99, 'filas=' + n);
    return n + ' logros';
  });
  await audit.check('MENU-06', 'La pestaña Bestiario agrupa por mapa', 'Menús', async () => {
    await page.click('#tabBes');
    await page.waitForTimeout(250);
    const groups = await page.locator('#mapCards .pg-cat').count();
    assert(groups === 10, 'grupos=' + groups);
    return groups + ' grupos';
  });
  await audit.check('MENU-07', 'El botón de personajes desde la portada abre la galería', 'Menús', async () => {
    await deep(page, 'hideOverlays();showCover();1');
    await page.waitForTimeout(150);
    await page.click('#coverCharBtn');
    await page.waitForTimeout(250);
    const o = await page.evaluate(() => __svTest.overlays);
    assert(o.charOverlay === true, JSON.stringify(o));
    return 'charOverlay visible';
  });
  await audit.check('MENU-08', 'La galería lista los 16 personajes', 'Menús', async () => {
    const n = await page.locator('#charCards .crow').count();
    assert(n === 16, 'chars=' + n);
    return n + ' personajes';
  });
  await audit.check('CHAR-LOCK', 'Los 6 personajes de pesadilla son seleccionables en el build de prueba', 'Personajes', async () => {
    const nightmares = await deep(page, "CHARS.filter(function(c){return c.unlockMap}).map(function(c){return c.id})");
    const bad = [];
    for (const id of nightmares) {
      const r = await page.evaluate((id) => {
        __deep.run(`selectedChar=${JSON.stringify(id)};renderCharCards();1`);
        const b = document.getElementById('startCharBtn');
        return { disabled: !!b.disabled, display: getComputedStyle(b).display, selected: window.__deep.run('selectedChar') };
      }, id);
      if (r.disabled || r.selected !== id) bad.push(id + ':' + JSON.stringify(r));
    }
    assert(nightmares.length === 6, 'esperaba 6 personajes de pesadilla, tengo ' + nightmares.length);
    assert(bad.length === 0, 'no seleccionables: ' + bad.join(', '));
    audit.evidence.push(await shot(page, 'chars-nightmare-unlocked'));
    return nightmares.join(', ');
  });
  await audit.check('MENU-09', 'La tienda de mejoras abre y lista categorías', 'Menús', async () => {
    await deep(page, 'hideOverlays();showCover();1');
    await page.waitForTimeout(120);
    await page.click('#coverShopBtn');
    await page.waitForTimeout(250);
    const o = await page.evaluate(() => __svTest.overlays);
    const rows = await page.locator('#shopCards .tile').count();
    assert(o.shopOverlay === true, JSON.stringify(o));
    assert(rows > 0, 'sin filas de tienda');
    return 'shopOverlay, ' + rows + ' filas';
  });
  await audit.check('MENU-10', 'Configuración abre y muestra controles', 'Menús', async () => {
    await deep(page, 'hideOverlays();showCover();1');
    await page.waitForTimeout(120);
    await page.click('#coverCfgBtn');
    await page.waitForTimeout(250);
    const o = await page.evaluate(() => __svTest.overlays);
    assert(o.cfgOverlay === true, JSON.stringify(o));
    return 'cfgOverlay visible';
  });
  await audit.check('MENU-11', 'Cambio de idioma ES→EN actualiza los textos', 'Menús', async () => {
    const before = await deep(page, "t('book.map.title')");
    await deep(page, "setLang('en');1");
    await page.waitForTimeout(250);
    const after = await deep(page, "t('book.map.title')");
    assert(before !== after, 'sin cambio: ' + before);
    await deep(page, "setLang('es');1");
    return before + ' → ' + after;
  });
  await audit.check('MENU-12', 'La portada cambia correctamente según idioma ES/EN', 'Menús', async () => {
    await deep(page, "setLang('es');hideOverlays();showCover();1");
    await page.waitForTimeout(250);
    const es = await page.evaluate(async () => {
      const b = document.getElementById('coverPlay');
      const bg = getComputedStyle(b).backgroundImage;
      const url = bg.replace(/^url\([\"']?/, '').replace(/[\"']?\)$/, '');
      const img = await new Promise((res) => { const i = new Image(); i.onload = () => res({ ok: true, w: i.naturalWidth, h: i.naturalHeight, src: i.src }); i.onerror = () => res({ ok: false, src: url }); i.src = url; });
      return { lang: window.__deep.run('LANG'), bg, url, img };
    });
    await shot(page, 'menu-cover-es');
    await deep(page, "setLang('en');hideOverlays();showCover();1");
    await page.waitForTimeout(350);
    const en = await page.evaluate(async () => {
      const b = document.getElementById('coverPlay');
      const bg = getComputedStyle(b).backgroundImage;
      const url = bg.replace(/^url\([\"']?/, '').replace(/[\"']?\)$/, '');
      const img = await new Promise((res) => { const i = new Image(); i.onload = () => res({ ok: true, w: i.naturalWidth, h: i.naturalHeight, src: i.src }); i.onerror = () => res({ ok: false, src: url }); i.src = url; });
      return { lang: window.__deep.run('LANG'), bg, url, img };
    });
    audit.evidence.push(await shot(page, 'menu-cover-en'));
    assert(es.url.includes('img/2.png') && !es.url.includes('2-en.png'), 'ES url=' + es.url);
    assert(en.url.includes('img/2-en.png'), 'EN url=' + en.url);
    assert(es.img && es.img.ok, 'ES imagen no carga: ' + JSON.stringify(es.img));
    assert(en.img && en.img.ok, 'EN imagen no carga: ' + JSON.stringify(en.img));
    await deep(page, "setLang('es');1");
    return 'ES=' + es.url.split('/').pop() + ' EN=' + en.url.split('/').pop();
  });

  // ============ C. COBERTURA DE MAPAS ============
  const mapResults = [];
  for (const m of INV.maps) {
    const tag = 'MAP-' + m.id;
    await audit.check(tag + '-1', `[${m.name}] inicia partida y genera enemigos`, 'Mapas', async () => {
      await startRun(page, { map: m.id, diff: 'normal', char: 'farolera' });
      const s = await snap(page);
      assert(s.state === 'playing', 'state=' + s.state);
      assert(s.enemies > 0, 'enemies=0');
      assert(s.player && s.player.hp > 0, 'jugador sin vida');
      return `enemigos=${s.enemies} fps=${s.fps.cur.toFixed(0)}`;
    });
    await audit.check(tag + '-2', `[${m.name}] programa el jefe final a ${Math.round(m.bossT / 60)}:00`, 'Mapas', async () => {
      const ev = await deep(page, 'events.map(function(e){return e.t})');
      const has = ev.some(t => Math.abs(t - m.bossT) < 0.001);
      assert(has, 'no hay evento en t=' + m.bossT + ' (eventos: ' + ev.join(',') + ')');
      return 'evento t=' + m.bossT;
    });
    await audit.check(tag + '-3', `[${m.name}] el jefe final aparece y se puede invocar`, 'Mapas', async () => {
      const b = await deep(page, 'spawnFinal();finalBoss?{name:finalBoss.K.name,hp:finalBoss.hp}:null');
      assert(b && b.hp > 0, JSON.stringify(b));
      return b.name + ' hp=' + b.hp;
    });
    await audit.check(tag + '-4', `[${m.name}] al derrotar al jefe se gana la partida`, 'Mapas', async () => {
      await deep(page, 'damageEnemy(finalBoss,1e12,0,0);1');
      await page.waitForTimeout(3000);
      const s = await snap(page);
      const o = await page.evaluate(() => __svTest.overlays);
      assert(s.state === 'won', 'state=' + s.state);
      assert(o.endOverlay === true, 'endOverlay oculto');
      return 'won, overlay de victoria';
    });
    mapResults.push(m.id);
    if (['bosque', 'encantado', 'carcel', 'carretera', 'mina'].includes(m.id)) {
      const f = await shot(page, 'map-' + m.id + '-win');
      audit.evidence.push(f);
    }
  }

  // ============ D. COBERTURA DE PERSONAJES ============
  for (const c of INV.chars) {
    const tag = 'CHAR-' + c.id;
    await audit.check(tag + '-1', `[${c.name}] arranca con su arma inicial (${c.weapon})`, 'Personajes', async () => {
      await startRun(page, { map: 'bosque', diff: 'normal', char: c.id });
      const s = await snap(page);
      assert(s.gear.w.length >= 1, 'sin armas');
      assert(s.gear.w[0][0] === c.weapon, 'arma=' + s.gear.w[0][0] + ' esperada=' + c.weapon);
      return 'arma=' + s.gear.w[0][0];
    });
    await audit.check(tag + '-2', `[${c.name}] la habilidad activa corresponde al personaje`, 'Personajes', async () => {
      const sk = await page.evaluate(() => __svTest.skillId);
      assert(sk === c.id, 'skill=' + sk);
      return 'skill=' + sk;
    });
    await audit.check(tag + '-3', `[${c.name}] la vida inicial respeta su ficha`, 'Personajes', async () => {
      const p = await api(page, 'player');
      const exp = c.hp + ((c.bonus && c.bonus.hp) || 0);
      assert(p.maxHp === exp, `maxHp=${p.maxHp} esperado=${exp}`);
      return `hp=${p.maxHp}`;
    });
  }
  await audit.check('CHAR-ALL', 'Las 16 habilidades se ejecutan sin error', 'Personajes', async () => {
    const out = [];
    for (const c of INV.chars) {
      await deep(page, `selectedChar=${JSON.stringify(c.id)};startGame();player._testInv=true;`);
      await page.waitForTimeout(120);
      await deep(page, 'skillCd=0;useSkill();1');
      const st = await snap(page);
      out.push(c.id + ':' + st.state);
    }
    assert(out.every(x => x.endsWith(':playing')), out.join(','));
    return out.join(' ');
  });
  const fchars = await shot(page, 'chars-all');
  audit.evidence.push(fchars);

  // ============ E. ARMAS Y EVOLUCIONES ============
  for (const w of INV.weapons) {
    await audit.check('WPN-' + w.id, `[${w.name}] daña a un enemigo cercano`, 'Armas', async () => {
      const r = await deep(page, `selectedMap='bosque';selectedDiff='normal';selectedChar='farolera';startGame();player._testInv=true;xpNeed=1e12;xp=0;gear.w.length=0;gear.p.length=0;recalc();addWeapon(${JSON.stringify(w.id)});recalc();var sum=0;for(var k=0;k<8;k++){var a=k/8*TAU;var d=makeEnemy('moth',player.x+Math.cos(a)*28,player.y+Math.sin(a)*28);d.hp=d.maxHp=1e12;d.sp=0;d.dmg=0;d.tr='';enemies.push(d);sum+=d.hp}for(var i=0;i<240;i++){update(1/60)};var alive=enemies.filter(function(e){return e.maxHp===1e12});var sum2=0;for(var j=0;j<alive.length;j++)sum2+=alive[j].hp;({sum0:sum,sum1:sum2,n:alive.length,bullets:bullets.length,rings:rings.length,zones:zones.length,patches:patches.length,lobs:lobs.length})`);
      assert(r.sum1 < r.sum0, 'no recibió daño: ' + JSON.stringify(r));
      return `daño=${Math.round(r.sum0 - r.sum1)} b=${r.bullets} r=${r.rings} z=${r.zones}`;
    });
    await audit.check('EVO-' + w.id, `[${w.evo.name}] se ofrece al maxear el arma + pasiva`, 'Evoluciones', async () => {
      const r = await deep(page, `gear.w.length=0;gear.p.length=0;recalc();addWeapon(${JSON.stringify(w.id)});var w=getW(${JSON.stringify(w.id)});w.lv=${WMAX};w.p=wparams(w);gear.p.push({id:${JSON.stringify(w.evo.need)},lv:1});recalc();var o=buildChoices(false);({has:o.some(function(x){return x.type==='evo'&&x.id===${JSON.stringify(w.id)}}),n:o.length})`);
      assert(r.has, 'no se ofreció la evolución: ' + JSON.stringify(r));
      return 'ofrecida (' + r.n + ' opciones)';
    });
  }
  await audit.check('WPN-MAX', 'maxOutGear completa 6 armas y 6 pasivos al máximo', 'Armas', async () => {
    await deep(page, "selectedMap='bosque';startGame();player._testInv=true;1");
    await api(page, 'maxOutGear');
    const s = await snap(page);
    assert(s.gear.w.length === 6, 'armas=' + s.gear.w.length);
    assert(s.gear.p.length === 6, 'pasivos=' + s.gear.p.length);
    assert(s.gear.w.every(x => x[1] === WMAX), 'alguna arma sin nivel máximo');
    return '6 armas nivel 8, 6 pasivos al máximo';
  });

  // ============ F. PASIVOS ============
  const passiveMap = {
    aceite: ['dmg', 1], mecha: ['cd', -1], lente: ['area', 1], pluma: ['pspd', 1], espejo: ['amount', 1],
    obsidiana: ['pierce', 1], ojo: ['crit', 1], corazon: ['maxHp', 1], savia: ['regen', 1], botas: ['speed', 1], iman: ['magnet', 1]
  };
  for (const p of INV.passives) {
    await audit.check('PSV-' + p.id, `[${p.name}] aplica su efecto al equiparlo`, 'Pasivos', async () => {
      const r = await deep(page, `selectedMap='bosque';startGame();player._testInv=true;gear.w.length=0;gear.p.length=0;recalc();var b={dmg:stats.dmg,cd:stats.cd,area:stats.area,pspd:stats.pspd,amount:stats.amount,pierce:stats.pierce,crit:stats.crit,maxHp:player.maxHp,regen:stats.regen,speed:stats.speed,magnet:stats.magnet};var id=${JSON.stringify(p.id)};if(id==='corazon'){applyChoice({type:'p',id:id})}else{gear.p.push({id:id,lv:1});recalc()}({before:b,after:{dmg:stats.dmg,cd:stats.cd,area:stats.area,pspd:stats.pspd,amount:stats.amount,pierce:stats.pierce,crit:stats.crit,maxHp:player.maxHp,regen:stats.regen,speed:stats.speed,magnet:stats.magnet}})`);
      const [key, dir] = passiveMap[p.id];
      const b = r.before[key], a = r.after[key];
      assert(dir > 0 ? a > b : a < b, `${key}: ${b} → ${a}`);
      return `${key}: ${b} → ${a}`;
    });
  }

  // ============ G. NIVEL, ELECCIÓN, COFRE ============
  await audit.check('LVL-01', 'Subir de nivel abre la elección de mejoras', 'Progresión', async () => {
    await startRun(page, { map: 'bosque' });
    await deep(page, 'xpNeed=1;xp=0;gainXp(1);1');
    await page.waitForTimeout(350);
    const o = await page.evaluate(() => __svTest.overlays);
    const n = await page.locator('#lvlCards .card').count();
    assert(o.lvlOverlay === true, JSON.stringify(o));
    assert(n >= 3, 'cards=' + n);
    return n + ' cartas';
  });
  await audit.check('LVL-02', 'Elegir una carta aplica la mejora y cierra el panel', 'Progresión', async () => {
    await page.waitForTimeout(350);
    const before = await page.evaluate(() => __svTest.gearSig);
    await deep(page, 'pick(0);1');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => __svTest.gearSig);
    const o = await page.evaluate(() => __svTest.overlays);
    assert(before !== after || o.lvlOverlay === false, 'no cambió nada');
    assert(o.lvlOverlay === false, 'panel sigue abierto');
    return 'mejora aplicada';
  });
  await audit.check('LVL-03', 'Barajar cambia las opciones y cobra monedas', 'Progresión', async () => {
    await deep(page, 'xpNeed=1;xp=0;coins=50;gainXp(1);1');
    await page.waitForTimeout(380);
    const b = await page.evaluate(() => ({ sig: __deep.snap().choiceOpts, coins: __svTest.coins }));
    await deep(page, 'reroll();1');
    await page.waitForTimeout(150);
    const a = await page.evaluate(() => ({ sig: __deep.snap().choiceOpts, coins: __svTest.coins }));
    assert(a.coins < b.coins, 'no cobró: ' + b.coins + '→' + a.coins);
    await deep(page, 'pick(0);1');
    return 'barajó y cobró ' + (b.coins - a.coins);
  });
  await audit.check('LVL-04', 'Saltar otorga experiencia extra', 'Progresión', async () => {
    await deep(page, 'xpNeed=1;xp=0;gainXp(1);1');
    await page.waitForTimeout(380);
    const b = await page.evaluate(() => ({ xp: __svTest.xp, lvl: __svTest.level, ov: __svTest.overlays.lvlOverlay }));
    await deep(page, 'skipChoice();1');
    await page.waitForTimeout(200);
    const a = await page.evaluate(() => ({ xp: __svTest.xp, lvl: __svTest.level, ov: __svTest.overlays.lvlOverlay }));
    assert(a.xp > b.xp || a.lvl > b.lvl, JSON.stringify({ b, a }));
    return `xp ${b.xp}→${a.xp}, nivel ${b.lvl}→${a.lvl}`;
  });
  await audit.check('LVL-05', 'El cofre ofrece una recompensa (no nivel)', 'Progresión', async () => {
    await deep(page, 'selectedMap=\'bosque\';startGame();player._testInv=true;pendLv=0;pendChest=1;openChoice();1');
    await page.waitForTimeout(300);
    const n = await page.locator('#lvlCards .card').count();
    const o = await page.evaluate(() => __svTest.overlays);
    assert(o.lvlOverlay === true && n >= 1, 'cards=' + n);
    await deep(page, 'pick(0);1');
    return n + ' cartas de cofre';
  });

  // ============ H. PAUSA ============
  await audit.check('PAUSE-01', 'Pausa con Escape muestra el panel y congela el tiempo', 'Pausa', async () => {
    await startRun(page, { map: 'bosque' });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    const o = await page.evaluate(() => __svTest.overlays);
    const e1 = await page.evaluate(() => __svTest.elapsed);
    await page.waitForTimeout(500);
    const e2 = await page.evaluate(() => __svTest.elapsed);
    assert(o.pauseOverlay === true, JSON.stringify(o));
    assert(Math.abs(e2 - e1) < 0.05, 'el tiempo avanzó: ' + e1 + '→' + e2);
    return 'pausado';
  });
  await audit.check('PAUSE-02', 'Reanudar continúa la partida', 'Pausa', async () => {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    const o = await page.evaluate(() => __svTest.overlays);
    const e = await page.evaluate(() => __svTest.elapsed);
    assert(o.pauseOverlay === false, JSON.stringify(o));
    assert(e > 0.5, 'elapsed=' + e);
    return 'reanudado';
  });

  // ============ I. DERROTA ============
  await audit.check('LOSE-01', 'Al quedarse sin vida se muestra derrota', 'Fin de partida', async () => {
    await startRun(page, { map: 'bosque' });
    await deep(page, 'player._testInv=false;player.hp=1;hurtPlayer(9999);1');
    await page.waitForTimeout(500);
    const s = await snap(page);
    const o = await page.evaluate(() => __svTest.overlays);
    assert(s.state === 'gameover', 'state=' + s.state);
    assert(o.endOverlay === true, 'sin overlay final');
    return 'gameover';
  });
  await audit.check('LOSE-02', 'La derrota muestra el resumen con mapa y dificultad', 'Fin de partida', async () => {
    const txt = await page.locator('#endLeft').innerText();
    assert(txt.length > 10, 'resumen vacío');
    return txt.split('\n')[0];
  });
  await audit.check('WIN-01', 'La victoria muestra resumen de victoria', 'Fin de partida', async () => {
    await startRun(page, { map: 'bosque' });
    await deep(page, 'spawnFinal();damageEnemy(finalBoss,1e12,0,0);1');
    await page.waitForTimeout(2900);
    const txt = await page.locator('#endLeft').innerText();
    const o = await page.evaluate(() => __svTest.overlays);
    assert(o.endOverlay === true, 'sin overlay');
    assert(/victoria|victory/i.test(txt), 'sin texto de victoria: ' + txt.slice(0, 60));
    return 'victoria';
  });
  await audit.check('WIN-02', 'Reintentar desde el final reinicia la partida', 'Fin de partida', async () => {
    await page.evaluate(() => document.getElementById('againBtn').click());
    await page.waitForTimeout(700);
    const s = await snap(page);
    assert(s.state === 'playing' && s.elapsed < 5, JSON.stringify({ state: s.state, elapsed: s.elapsed }));
    return 'reiniciada';
  });

  // ============ J. AUDIO ============
  for (const m of INV.maps) {
    await audit.check('AUD-' + m.id, `[${m.name}] asigna el tema musical correcto`, 'Audio', async () => {
      await deep(page, `selectedMap=${JSON.stringify(m.id)};SFX.music.setTheme(${JSON.stringify(m.id)});1`);
      await page.waitForTimeout(120);
      const i = await page.evaluate(() => __svTest.music);
      assert(i.theme === m.id, 'theme=' + i.theme);
      return 'theme=' + i.theme + ' file=' + (i.file || 'synth');
    });
  }
  await audit.check('AUD-01', 'Silenciar apaga el audio y volver a activar lo enciende', 'Audio', async () => {
    const a = await deep(page, '(function(){var m=SFX.toggle();var muted=SFX.muted();SFX.toggle();return {m:m,muted:muted,after:SFX.muted()}})()');
    assert(a.muted === true && a.after === false, JSON.stringify(a));
    return 'toggle ok';
  });
  await audit.check('AUD-02', 'El control de volumen de música acepta cambios', 'Audio', async () => {
    const i = await page.evaluate(() => { __svTest.setMusicVol(40); return __svTest.music; });
    assert(typeof i.busTarget === 'number', JSON.stringify(i));
    return 'busTarget=' + i.busTarget;
  });
  await audit.check('AUD-03', 'Los 4 archivos MP3 de música existen y se sirven', 'Audio', async () => {
    const files = ['audio/music1.mp3', 'audio/music2.mp3', 'audio/music3.mp3', 'audio/music4.mp3'];
    const out = [];
    for (const f of files) {
      const r = await page.evaluate(async (u) => {
        try { const res = await fetch(u); const b = await res.arrayBuffer(); return { ok: res.ok, status: res.status, bytes: b.byteLength, type: res.headers.get('content-type') }; }
        catch (e) { return { ok: false, err: String(e) }; }
      }, '/' + f);
      out.push(f + ':' + (r.ok ? r.status + '/' + r.bytes + 'B' : 'FAIL'));
      assert(r.ok && r.bytes > 1000, f + ' ' + JSON.stringify(r));
    }
    return out.join(' ');
  });
  await audit.check('AUD-04', 'Cada tema con archivo se puede precargar en un elemento <audio>', 'Audio', async () => {
    const files = ['audio/music1.mp3', 'audio/music2.mp3', 'audio/music3.mp3', 'audio/music4.mp3'];
    const out = [];
    for (const f of files) {
      const r = await page.evaluate((u) => new Promise((res) => {
        const a = new Audio();
        const done = (v) => { a.src = ''; res(v); };
        a.addEventListener('loadedmetadata', () => done({ ok: true, dur: a.duration }));
        a.addEventListener('error', () => done({ ok: false, code: a.error && a.error.code }));
        a.src = u; a.load();
        setTimeout(() => done({ ok: false, timeout: true }), 4000);
      }), '/' + f);
      out.push(f + ':' + (r.ok ? 'dur=' + (r.dur || 0).toFixed(1) : 'FAIL'));
      assert(r.ok, f + ' ' + JSON.stringify(r));
    }
    return out.join(' ');
  });

  // ============ K. RESPONSIVE ============
  const viewports = [
    { id: 'desktop-1920', w: 1920, h: 1080 },
    { id: 'desktop-1280', w: 1280, h: 720 },
    { id: 'tablet-1024', w: 1024, h: 768 },
    { id: 'mobile-390', w: 390, h: 844, touch: true },
    { id: 'mobile-land-844', w: 844, h: 390, touch: true }
  ];
  for (const v of viewports) {
    const c2 = await browser.newContext({ viewport: { width: v.w, height: v.h }, hasTouch: !!v.touch, isMobile: !!v.touch });
    const p2 = await c2.newPage();
    const perr = [];
    p2.on('pageerror', e => perr.push(String(e)));
    await p2.goto(`${BASE}/index-all.html?test=1&deep=1`, { waitUntil: 'load' });
    await p2.waitForFunction(() => window.__svTest, null, { timeout: 20000 });
    await audit.check('RESP-' + v.id, `[${v.w}x${v.h}] la interfaz cabe sin desborde`, 'Responsive', async () => {
      const r = await p2.evaluate(() => {
        const d = document.documentElement;
        const cv = document.getElementById('game');
        const cr = cv.getBoundingClientRect();
        return { sw: d.scrollWidth, cw: d.clientWidth, sh: d.scrollHeight, ch: d.clientHeight, canvas: { w: cr.width, h: cr.height }, coarse: __svTest.coarse };
      });
      assert(r.sw <= r.cw + 2, `scrollWidth ${r.sw} > ${r.cw}`);
      assert(r.canvas.w > 0 && r.canvas.h > 0, 'canvas 0');
      return JSON.stringify(r.canvas) + ' coarse=' + r.coarse;
    });
    await audit.check('RESP-' + v.id + '-run', `[${v.w}x${v.h}] una partida renderiza y responde`, 'Responsive', async () => {
      await p2.evaluate(() => { __svTest.newRun('bosque'); });
      await p2.waitForTimeout(1600);
      const s = await p2.evaluate(() => __deep.snap());
      assert(s.state === 'playing' && s.enemies > 0, JSON.stringify({ state: s.state, e: s.enemies }));
      assert(perr.length === 0, perr.join(' | '));
      return 'enemigos=' + s.enemies;
    });
    if (v.touch) {
      await audit.check('RESP-' + v.id + '-touch', `[${v.w}x${v.h}] el joystick táctil se activa con puntero`, 'Responsive', async () => {
        const b = await p2.evaluate(() => ({ coarse: __svTest.coarse, jr: __deep.run('JR()') }));
        assert(b.coarse === true, 'coarse=false');
        assert(b.jr >= 14, 'JR=' + b.jr);
        return 'coarse=true JR=' + b.jr;
      });
    }
    const f = await shot(p2, 'resp-' + v.id);
    audit.evidence.push(f);
    await c2.close();
  }

  // ============ L. RENDIMIENTO ============
  await startRun(page, { map: 'mina', diff: 'dificil' });
  await page.evaluate(() => __deep.capEnemies(650));
  for (const hz of [60, 120, 180]) {
    await audit.check('PERF-' + hz, `Presupuesto de cuadro a ${hz} Hz (${(1000 / hz).toFixed(1)} ms)`, 'Rendimiento', async () => {
      const r = await deep(page, `(function(){var st=state;state='paused';var N=60,dt=${(1 / hz).toFixed(6)};var t0=performance.now();for(var i=0;i<N;i++){update(dt);render()}var ms=(performance.now()-t0)/N;state=st;return {ms:ms,budget:${(1000 / hz).toFixed(4)},enemies:enemies.length,bullets:bullets.length,particles:particles.length}})()`);
      audit.metrics['frame_' + hz] = r.ms;
      return `${r.ms.toFixed(2)} ms/cuadro (ene=${r.enemies} proj=${r.bullets} part=${r.particles})`;
    });
  }
  await audit.check('PERF-01', 'El contador de FPS se estabiliza cerca de 60 en headless', 'Rendimiento', async () => {
    await page.waitForTimeout(2500);
    const s = await snap(page);
    assert(s.fps.cur > 45, 'fps=' + s.fps.cur);
    return 'fps=' + s.fps.cur.toFixed(1) + ' avg=' + s.fps.avg.toFixed(1) + ' drops=' + s.fps.drops;
  });
  await audit.check('PERF-02', 'El juego sostiene 650 enemigos simultáneos', 'Rendimiento', async () => {
    const n = await page.evaluate(() => __deep.capEnemies(650));
    assert(n >= 640 && n <= 660, 'enemies=' + n);
    return 'enemies=' + n;
  });
  await audit.check('PERF-03', 'Con 650 enemigos no hay errores ni caída catastrófica', 'Rendimiento', async () => {
    const r = await deep(page, `(function(){var st=state;state='paused';var t0=performance.now();for(var i=0;i<30;i++){update(1/60);render()}var ms=(performance.now()-t0)/30;state=st;return {ms:ms}})()`);
    assert(r.ms < 60, 'ms=' + r.ms);
    return r.ms.toFixed(2) + ' ms/cuadro con 650 enemigos';
  });
  await audit.check('PERF-04', 'El límite duro de 650 enemigos no se excede', 'Rendimiento', async () => {
    const r = await deep(page, `(function(){
      selectedMap='bosque';selectedDiff='normal';selectedChar='farolera';startGame();player._testInv=true;xpNeed=1e12;xp=0;
      var out={};
      out.fill1=__deep.capEnemies(650);spawnFinal();out.afterFinal=enemies.length;
      out.fill2=__deep.capEnemies(650);spawnMini();out.afterMini=enemies.length;
      out.fill3=__deep.capEnemies(650);quietRing('moth',100);out.afterQuiet=enemies.length;
      out.fill4=__deep.capEnemies(650);ringEvent('moth',100);out.afterRing=enemies.length;
      return out;
    })()`);
    const over = Math.max(r.afterFinal, r.afterMini, r.afterQuiet, r.afterRing);
    if (over > 650) {
      audit.bug('BUG-ENEMY-CAP', 'El build de prueba puede superar el límite de 650 enemigos', SEV.MED, 'Rendimiento / spawns',
        'Iniciar una partida, llenar el campo con 650 enemigos y forzar un jefe final, un mini-jefe o una oleada en anillo.',
        'MAX_EN=650 debería ser un límite duro; los jefes críticos deben liberar un hueco en vez de desbordar el array.',
        `El contador llega a ${r.afterFinal} tras el jefe final, ${r.afterMini} tras un mini-jefe y ${r.afterQuiet} tras una oleada; el máximo observado es ${over}.`,
        'tests/qa-index-all/evidencias/enemy-cap-exceeded.txt',
        'index-all no incluye pushEnemy/pushEnemyCritical del build de producción: spawnFinal/spawnMini hacen enemies.push sin control y quietRing/ringEvent permiten MAX_EN+20.');
    }
    assert(over <= 650, 'máximo observado=' + over + ' ' + JSON.stringify(r));
    return 'máximo=' + over;
  });

  // ============ M. MODIFICADORES ============
  for (const mod of INV.mods) {
    await audit.check('MOD-' + mod.id, `[${mod.name}] activa y aplica su efecto`, 'Modificadores', async () => {
      const r = await deep(page, `meta.mods={};meta.mods[${JSON.stringify(mod.id)}]=1;selectedMap='bosque';startGame();player._testInv=true;applyMods();({spd:MOD.spd,hp:MOD.hp,spawn:MOD.spawn,heal:MOD.heal,mul:MOD.mul,cristal:MOD.cristal,bonus:modBonus()})`);
      assert(r.bonus > 0, 'bonus=0');
      if (mod.id === 'veloz') assert(r.spd > 1, 'spd=' + r.spd);
      if (mod.id === 'rocosos') assert(r.hp > 1, 'hp=' + r.hp);
      if (mod.id === 'horda') assert(r.spawn > 1, 'spawn=' + r.spawn);
      if (mod.id === 'sincura') assert(r.heal === 0, 'heal=' + r.heal);
      if (mod.id === 'cristal') assert(r.cristal === 1, 'cristal=' + r.cristal);
      return JSON.stringify(r);
    });
  }
  await deep(page, 'meta.mods={};1');

  // ============ N. TIENDA Y MERCADER ============
  await audit.check('SHOP-01', 'La tienda de partida ofrece entre 3 y 4 objetos', 'Tienda', async () => {
    await startRun(page, { map: 'bosque' });
    const ids = await page.evaluate(() => __svTest.rollShop());
    assert(Array.isArray(ids) && ids.length >= 3 && ids.length <= 4, JSON.stringify(ids));
    return ids.join(',');
  });
  await audit.check('SHOP-02', 'Se puede comprar un objeto del mercader', 'Tienda', async () => {
    const r = await deep(page, `selectedMap='bosque';startGame();player._testInv=true;coins=9999;var c=__svTest.openShopWith('pocion');({cost:c,shop:__svTest.shopOpen,opts:__svTest.shopOpts})`);
    assert(r.shop === true && r.opts.length === 1, JSON.stringify(r));
    await page.waitForTimeout(350);
    await deep(page, 'pick(0);1');
    await page.waitForTimeout(200);
    return 'comprado por ' + r.cost;
  });

  // ============ O. PERSISTENCIA ============
  await audit.check('PERS-01', 'El progreso se guarda bajo la clave TEST', 'Persistencia', async () => {
    await deep(page, 'meta.bank=123456;saveMeta();1');
    const v = await page.evaluate(() => JSON.parse(localStorage.getItem('sombras-meta-TEST') || '{}').bank);
    assert(v === 123456, 'bank guardado=' + v);
    return 'bank=' + v;
  });
  await audit.check('PERS-02', 'La clave de producción no se toca', 'Persistencia', async () => {
    const v = await page.evaluate(() => localStorage.getItem('sombras-meta'));
    assert(v === null, 'se escribió sombras-meta: ' + v);
    return 'sombras-meta intacta (null)';
  });
  await audit.check('PERS-03', 'Recargar conserva el banco de prueba', 'Persistencia', async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__svTest, null, { timeout: 20000 });
    const b = await deep(page, 'meta.bank');
    assert(b >= 99999, 'bank=' + b);
    return 'bank=' + b;
  });

  // ============ P. UI/HUD ============
  await startRun(page, { map: 'selva' });
  await audit.check('HUD-01', 'El HUD dibuja contenido no vacío', 'HUD', async () => {
    const h = await page.evaluate(() => __svTest.hudSnap());
    const on = h.a.reduce((s, v) => s + v, 0);
    assert(on > 50, 'píxeles=' + on);
    return on + ' px de HUD';
  });
  await audit.check('HUD-02', 'El panel de FPS se puede alternar', 'HUD', async () => {
    const a = await page.evaluate(() => { __svTest.toggleFps(); return __svTest.fpsVis; });
    const b = await page.evaluate(() => { __svTest.toggleFps(); return __svTest.fpsVis; });
    assert(a !== b, 'no alternó');
    return 'toggle ok';
  });
  await audit.check('INPUT-01', 'El teclado mueve al jugador', 'Controles', async () => {
    await startRun(page, { map: 'bosque' });
    const p0 = await api(page, 'player');
    await page.keyboard.down('d');
    await page.waitForTimeout(500);
    await page.keyboard.up('d');
    const p1 = await api(page, 'player');
    assert(p1.x > p0.x + 2, `x ${p0.x} → ${p1.x}`);
    return `x ${p0.x.toFixed(1)} → ${p1.x.toFixed(1)}`;
  });
  await audit.check('INPUT-02', 'La habilidad se puede lanzar con la barra espaciadora', 'Controles', async () => {
    await deep(page, 'skillCd=0;1');
    await page.keyboard.down(' ');
    await page.waitForTimeout(120);
    await page.keyboard.up(' ');
    await page.waitForTimeout(120);
    const cd = await page.evaluate(() => __svTest.skillCd);
    assert(cd > 0, 'cd=' + cd);
    return 'cd=' + cd.toFixed(1);
  });


  // ============ R. REGRESIONES DE LAS CORRECCIONES (post-fix) ============
  await audit.check('FIX-CHAR-01', 'Los 16 personajes existen y est?n desbloqueados en meta', 'Regresi?n personajes', async () => {
    const r = await deep(page, "({total:CHARS.length,ids:CHARS.map(function(c){return c.id}),missing:CHARS.filter(function(c){return !meta.chars[c.id]}).map(function(c){return c.id})})");
    assert(r.total === 16, 'total=' + r.total);
    assert(r.missing.length === 0, 'bloqueados=' + r.missing.join(','));
    return '16/16 ids=' + r.ids.join(',');
  });
  await audit.check('FIX-CHAR-02', 'Los 16 personajes aparecen en selecci?n y se pueden elegir uno por uno', 'Regresi?n personajes', async () => {
    await deep(page, "charBack='cover';showCharSelect();1");
    await page.waitForTimeout(250);
    const ids = await deep(page, 'CHARS.map(function(c){return c.id})');
    const cards = await page.locator('#charCards .crow').count();
    assert(cards === 16, 'cards=' + cards);
    const bad = [];
    for (const id of ids) {
      const r = await page.evaluate((id) => {
        __deep.run('selectedChar=' + JSON.stringify(id) + ';renderCharCards();1');
        const b = document.getElementById('startCharBtn');
        const row = Array.from(document.querySelectorAll('#charCards .crow')).find(x => x.classList.contains('sel'));
        return { disabled: !!b.disabled, selected: window.__deep.run('selectedChar'), hasSel: !!row };
      }, id);
      if (r.disabled || r.selected !== id || !r.hasSel) bad.push(id + ':' + JSON.stringify(r));
    }
    assert(bad.length === 0, bad.join(' | '));
    audit.evidence.push(await shot(page, 'fix-chars-all-selectable'));
    return cards + ' tarjetas, 16/16 seleccionables';
  });
  await audit.check('FIX-CHAR-03', 'Cada personaje conserva arma/habilidad/HP inicial esperados', 'Regresi?n personajes', async () => {
    const bad = [];
    const chars = INV.chars;
    for (const c of chars) {
      const r = await deep(page, `(function(){selectedMap='bosque';selectedDiff='normal';selectedChar=${JSON.stringify(c.id)};startGame();player._testInv=true;var out={id:selectedChar,weapon:gear.w[0]?gear.w[0].id:null,skill:__svTest.skillId,hp:player.hp,maxHp:player.maxHp,speed:player.charSpeedMul,hasChar:CHARS.some(function(x){return x.id===selectedChar})};return out})()`);
      const expHp = c.hp + ((c.bonus && c.bonus.hp) || 0);
      if (r.weapon !== c.weapon) bad.push(c.id + ':arma=' + r.weapon + '!=' + c.weapon);
      if (r.skill !== c.id) bad.push(c.id + ':skill=' + r.skill);
      if (r.maxHp !== expHp) bad.push(c.id + ':hp=' + r.maxHp + '!=' + expHp);
      if (!r.hasChar) bad.push(c.id + ':no-existe');
    }
    assert(bad.length === 0, bad.join(' | '));
    return '16/16 arma+skill+HP ok';
  });
  await audit.check('FIX-CHAR-04', 'Tras recargar la p?gina los 16 personajes siguen desbloqueados', 'Regresi?n personajes', async () => {
    // Contexto limpio sin init-script de clearStorage para medir persistencia real.
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const p2 = await c2.newPage();
    await p2.goto(`${BASE}/index-all.html?test=1&deep=1`, { waitUntil: 'load' });
    await p2.waitForFunction(() => window.__svTest && window.__deep, null, { timeout: 20000 });
    // Simular estado guardado parcial viejo (solo 10) y recargar: el fix debe re-forzar los 16.
    await p2.evaluate(() => { const m = JSON.parse(localStorage.getItem('sombras-meta-TEST')||'{}'); const ten={farolera:1,rastreador:1,guardian:1,elfa:1,maga:1,caballero:1,druida:1,clerica:1,nigromante:1,alquimista:1}; m.chars=ten; localStorage.setItem('sombras-meta-TEST', JSON.stringify(m)); });
    await p2.reload({ waitUntil: 'load' });
    await p2.waitForFunction(() => window.__svTest && window.__deep, null, { timeout: 20000 });
    await p2.waitForTimeout(200);
    const r = await p2.evaluate(() => ({ missing: window.__deep.run("CHARS.filter(function(c){return !meta.chars[c.id]}).map(function(c){return c.id})"), bank: window.__deep.run('meta.bank'), total: window.__deep.run('CHARS.length'), saved: JSON.parse(localStorage.getItem('sombras-meta-TEST')||'{}').chars||{} }));
    await c2.close();
    assert(r.total === 16, 'total=' + r.total);
    assert(r.missing.length === 0, 'bloqueados tras reload=' + r.missing.join(',') + ' saved=' + JSON.stringify(r.saved));
    return 'reload ok, bank=' + r.bank + ' (simul? meta vieja con 10 chars)';
  });
  await audit.check('FIX-CHAR-05', 'Cambiar de mapa no pierde acceso a los personajes', 'Regresi?n personajes', async () => {
    const bad = [];
    for (const map of ['bosque','encantado','mina']) {
      await deep(page, `selectedMap=${JSON.stringify(map)};1`);
      const missing = await deep(page, "CHARS.filter(function(c){return !meta.chars[c.id]}).map(function(c){return c.id})");
      if (missing.length) bad.push(map + ':' + missing.join(','));
    }
    assert(bad.length === 0, bad.join(' | '));
    return 'bosque/encantado/mina ok';
  });

  await audit.check('FIX-CAP-01', 'El l?mite MAX_EN se respeta en escenarios de borde', 'Regresi?n enemigos', async () => {
    const r = await deep(page, `(function(){
      function reset(){selectedMap='bosque';selectedDiff='normal';selectedChar='farolera';startGame();player._testInv=true;xpNeed=1e12;xp=0;enemies.length=0;bullets.length=0;eshots.length=0;particles.length=0;pickups.length=0;zones.length=0;patches.length=0;rings.length=0;finalBoss=null;return 1}
      var out={};
      reset(); out.zero=enemies.length;
      reset(); __deep.capEnemies(50); out.moderate=enemies.length;
      reset(); out.c640=__deep.capEnemies(640);
      reset(); out.c649=__deep.capEnemies(649);
      reset(); out.c650=__deep.capEnemies(650);
      reset(); __deep.capEnemies(650); spawnCluster(); out.afterCluster=enemies.length;
      reset(); __deep.capEnemies(650); spawnMini(); out.afterMini=enemies.length;
      reset(); __deep.capEnemies(650); spawnFinal(); out.afterFinal=enemies.length;
      reset(); __deep.capEnemies(650); ringEvent('moth',100); out.afterRing=enemies.length;
      reset(); __deep.capEnemies(650); quietRing('moth',100); out.afterQuiet=enemies.length;
      reset(); __deep.capEnemies(650); spawnFinal(); spawnMini(); ringEvent('moth',100); quietRing('moth',100); out.afterChain=enemies.length;
      return out;
    })()`);
    const vals = Object.values(r).filter(v => typeof v === 'number');
    const over = Math.max(...vals);
    assert(over <= 650, 'm?ximo=' + over + ' ' + JSON.stringify(r));
    assert(r.afterFinal <= 650 && r.afterMini <= 650 && r.afterRing <= 650 && r.afterQuiet <= 650, JSON.stringify(r));
    return JSON.stringify(r);
  });
  await audit.check('FIX-CAP-02', 'Con l?mite lleno los jefes cr?ticos siguen apareciendo', 'Regresi?n enemigos', async () => {
    const r = await deep(page, `(function(){
      selectedMap='bosque';selectedDiff='normal';selectedChar='farolera';startGame();player._testInv=true;xpNeed=1e12;xp=0;__deep.capEnemies(650);
      spawnFinal(); var finalOk = !!(finalBoss && !finalBoss.dead && enemies.indexOf(finalBoss)>=0);
      __deep.capEnemies(650); var had=finalBoss; spawnMini(); var miniCount=enemies.filter(function(e){return e.boss && e.K && !e.K.final}).length;
      return {finalOk:finalOk,miniCount:miniCount,len:enemies.length,hasFinal:enemies.indexOf(had)>=0};
    })()`);
    assert(r.finalOk === true, 'final no insertado: ' + JSON.stringify(r));
    assert(r.miniCount >= 1, 'mini no insertado: ' + JSON.stringify(r));
    assert(r.len <= 650, 'len=' + r.len);
    return JSON.stringify(r);
  });
  await audit.check('FIX-CAP-03', 'Eliminar enemigos libera espacio y no hay errores al reaparecer', 'Regresi?n enemigos', async () => {
    const r = await deep(page, `(function(){
      selectedMap='bosque';selectedDiff='normal';selectedChar='farolera';startGame();player._testInv=true;xpNeed=1e12;xp=0;__deep.capEnemies(650);
      var before=enemies.length;
      for(var i=0;i<100;i++){enemies[i].dead=true;enemies[i].hp=0}
      enemies=enemies.filter(function(e){return !e.dead});
      var afterKill=enemies.length;
      for(var k=0;k<200;k++) spawnCluster();
      var afterSpawn=enemies.length;
      return {before:before,afterKill:afterKill,afterSpawn:afterSpawn};
    })()`);
    assert(r.afterKill < r.before, 'no liber?: ' + JSON.stringify(r));
    assert(r.afterSpawn <= 650, 'se pas? tras respawn: ' + JSON.stringify(r));
    assert(r.afterSpawn > r.afterKill, 'no reapareci?: ' + JSON.stringify(r));
    return JSON.stringify(r);
  });
  await audit.check('FIX-CAP-04', 'Reinicio y cambio de mapa mantienen el l?mite', 'Regresi?n enemigos', async () => {
    const maps = ['bosque','encantado','mina','carretera'];
    const bad = [];
    for (const map of maps) {
      const r = await deep(page, `(function(){selectedMap=${JSON.stringify(map)};selectedDiff='normal';selectedChar='farolera';startGame();player._testInv=true;__deep.capEnemies(650);spawnFinal();spawnMini();ringEvent('moth',80);quietRing('moth',80);return enemies.length})()`);
      if (r > 650) bad.push(map + ':' + r);
    }
    assert(bad.length === 0, bad.join(','));
    return 'ok ' + maps.join(',');
  });
  await audit.check('FIX-CAP-05', 'Partida prolongada con spawns repetidos no supera MAX_EN', 'Regresi?n enemigos', async () => {
    const r = await deep(page, `(function(){
      selectedMap='bosque';selectedDiff='normal';selectedChar='farolera';startGame();player._testInv=true;xpNeed=1e12;xp=0;
      __deep.capEnemies(650);
      var max=0;
      for(var i=0;i<300;i++){
        if(i%30===0) ringEvent('moth',40);
        if(i%45===0) quietRing('moth',40);
        if(i%90===0) spawnCluster();
        update(1/60);
        if(enemies.length>max) max=enemies.length;
      }
      return {max:max,final:enemies.length};
    })()`);
    assert(r.max <= 650, 'max=' + r.max);
    return JSON.stringify(r);
  });

  await audit.check('FIX-COVER-01', 'Portada ES/EN: inicio, cambio, persistencia y recarga', 'Regresi?n portada', async () => {
    await deep(page, "setLang('es');1");
    await deep(page, "hideOverlays();showCover();1");
    await page.waitForTimeout(200);
    const es1 = await page.evaluate(() => getComputedStyle(document.getElementById('coverPlay')).backgroundImage);
    await deep(page, "setLang('en');1");
    await page.waitForTimeout(200);
    const en1 = await page.evaluate(() => getComputedStyle(document.getElementById('coverPlay')).backgroundImage);
    await deep(page, "setLang('es');1");
    await page.waitForTimeout(200);
    const es2 = await page.evaluate(() => getComputedStyle(document.getElementById('coverPlay')).backgroundImage);
    // persistencia: contexto nuevo SIN clearStorage para simular inicio real con cfg guardada
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const p2 = await c2.newPage();
    await p2.goto(`${BASE}/index-all.html?test=1&deep=1`, { waitUntil: 'load' });
    await p2.waitForFunction(() => window.__svTest && window.__deep, null, { timeout: 20000 });
    await p2.evaluate(() => { window.__deep.run("setLang('en');saveCfg();1"); });
    await p2.waitForTimeout(150);
    await p2.reload({ waitUntil: 'load' });
    await p2.waitForFunction(() => window.__svTest && window.__deep, null, { timeout: 20000 });
    await p2.waitForTimeout(250);
    await p2.evaluate(() => { window.__deep.run("hideOverlays();showCover();1"); });
    await p2.waitForTimeout(200);
    const enReload = await p2.evaluate(() => ({ bg: getComputedStyle(document.getElementById('coverPlay')).backgroundImage, lang: window.__deep.run('LANG'), cfg: localStorage.getItem('sombras-cfg-v1') }));
    await c2.close();
    assert(es1.includes('img/2.png') && !es1.includes('2-en'), 'ES inicial=' + es1);
    assert(en1.includes('img/2-en.png'), 'EN=' + en1);
    assert(es2.includes('img/2.png') && !es2.includes('2-en'), 'ES vuelta=' + es2);
    assert(enReload.lang === 'en', 'lang tras reload=' + enReload.lang + ' cfg=' + enReload.cfg);
    assert(enReload.bg.includes('img/2-en.png'), 'bg tras reload=' + enReload.bg);
    await deep(page, "setLang('es');1");
    audit.evidence.push(await shot(page, 'fix-cover-en-reload'));
    return 'ES/EN switch+reload ok';
  });
  await audit.check('FIX-COVER-02', 'La imagen de portada EN existe y carga (200/naturalWidth)', 'Regresi?n portada', async () => {
    const r = await page.evaluate(async () => {
      const urls = ['/img/2.png', '/img/2-en.png'];
      const out = [];
      for (const u of urls) {
        const res = await fetch(u);
        const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok({ ok: true, w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => ok({ ok: false }); i.src = u; });
        out.push({ u, status: res.status, type: res.headers.get('content-type'), img });
      }
      return out;
    });
    for (const it of r) {
      assert(it.status === 200, it.u + ' status=' + it.status);
      assert(it.img.ok && it.img.w > 10, it.u + ' img=' + JSON.stringify(it.img));
    }
    return r.map(x => x.u + ':' + x.status + ' ' + x.img.w + 'x' + x.img.h).join(' | ');
  });
  // ============ Q. ROBUSTEZ / ERRORES ============
  await audit.check('ERR-01', 'Sin errores de consola durante toda la batería', 'Robustez', () => {
    const bad = [...errs.pageerror, ...errs.console.filter(x => !/favicon/i.test(x))];
    assert(bad.length === 0, bad.slice(0, 5).join(' | '));
    return '0 errores';
  });
  await audit.check('ERR-02', 'Sin peticiones fallidas durante toda la batería', 'Robustez', () => {
    const real = errs.requestfailed.filter(u => !/audio\/music\d+\.mp3/.test(u));
    assert(real.length === 0, real.slice(0, 5).join(' | '));
    const aborted = errs.requestfailed.length - real.length;
    return '0 fallos reales' + (aborted ? ` (${aborted} abortos de audio por cambio de tema)` : '');
  });
  await audit.check('ERR-03', 'Sin promesas rechazadas sin manejar', 'Robustez', async () => {
    const r = await page.evaluate(() => (window.__rejections || []).length);
    assert(r === 0, r + ' rechazos');
    return '0 rechazos';
  });


  // ============ CLOSE ============
  const outName = process.env.QA_OUT || 'results.json';
  const out = audit.save(outName);
  console.log('\n===== RESUMEN =====');
  console.log(JSON.stringify(out.meta, null, 2));
  console.log('bugs:', out.bugs.length);
  console.log('saved:', outName);
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
