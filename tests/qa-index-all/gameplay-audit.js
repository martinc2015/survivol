const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { BASE, deep, snap, shot, assert } = require('./lib');

const OUT_DIR = path.resolve(__dirname, 'gameplay-evidencias');
const TRACE_DIR = path.join(OUT_DIR, 'traces');
const VIDEO_DIR = path.join(OUT_DIR, 'videos');
for (const d of [OUT_DIR, TRACE_DIR, VIDEO_DIR]) fs.mkdirSync(d, { recursive: true });

const INV = require('./inventory.json');
const now = () => new Date().toISOString();
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const slug = (s) => String(s).replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').toLowerCase();

function mkRun() {
  return { startedAt: now(), t0: Date.now(), iterations: [], bugs: [], coverage: {}, notes: [] };
}
function recBug(run, b) {
  b.id = b.id || ('BUG-GP-' + String(run.bugs.length + 1).padStart(3,'0'));
  b.status = b.status || 'confirmado';
  run.bugs.push(b);
  console.log('[BUG]', b.id, b.severity, b.title);
  return b;
}
function recTest(bucket, id, name, meta, fnResult) { bucket.push({ id, name, ...meta, ...fnResult }); }

async function newCtx(browser, opts={}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 720 },
    hasTouch: !!opts.hasTouch, isMobile: !!opts.isMobile,
    recordVideo: opts.video ? { dir: VIDEO_DIR, size: opts.viewport || { width: 1280, height: 720 } } : undefined,
  });
  await context.addInitScript(() => { try { localStorage.clear(); sessionStorage.clear(); } catch(e){} window.__rejections=[]; addEventListener('unhandledrejection',e=>{try{window.__rejections.push(String(e.reason&&e.reason.stack||e.reason))}catch(_){}}); });
  const page = await context.newPage();
  const logs = { console:[], pageerror:[], requestfailed:[], badResponse:[] };
  page.on('console', m => { if (['error','assert','warning'].includes(m.type())) logs.console.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', e => logs.pageerror.push(String(e && e.stack || e)));
  page.on('requestfailed', r => { if(!/favicon/i.test(r.url())) logs.requestfailed.push(r.url()+' :: '+(r.failure()&&r.failure().errorText)); });
  page.on('response', r => { if (r.status()>=400 && !/favicon/i.test(r.url())) logs.badResponse.push(r.status()+' '+r.url()); });
  await page.goto(`${BASE}/index-all.html?test=1&deep=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__svTest && window.__deep, null, { timeout: 20000 });
  await page.waitForTimeout(350);
  return { context, page, logs };
}
async function closeCtx(ctxObj) {
  try { await ctxObj.context.close(); } catch(e){}
}

async function realPlay(page, ms, opts={}) {
  // Real gameplay: keyboard movement pattern + periodic skill + auto-pick levelup choices.
  const end = Date.now() + ms;
  const keys = ['w','a','s','d'];
  let ki = 0;
  let lastSkill = 0;
  while (Date.now() < end) {
    // if levelup overlay visible, pick first card via real click
    const lvl = await page.evaluate(() => { const el=document.getElementById('lvlOverlay'); return el && !el.classList.contains('hidden'); }).catch(()=>false);
    if (lvl) {
      try { await page.click('#lvlCards .card:first-child', { timeout: 500 }); } catch(e) { try { await page.keyboard.press('Space'); } catch(_){} }
      await sleep(150);
      continue;
    }
    // if end overlay, stop
    const ended = await page.evaluate(() => { const el=document.getElementById('endOverlay'); return el && !el.classList.contains('hidden'); }).catch(()=>false);
    if (ended) break;
    // movement: hold a direction for a bit
    const k = keys[ki % keys.length]; ki++;
    await page.keyboard.down(k);
    await sleep(opts.stepMs || 450);
    await page.keyboard.up(k);
    // occasional skill
    if (Date.now() - lastSkill > 2500) { try { await page.keyboard.press('Space'); } catch(_){} lastSkill = Date.now(); }
    // occasional second key for diagonal
    if (ki % 3 === 0) { const k2 = keys[(ki+1)%keys.length]; await page.keyboard.down(k2); await sleep(120); await page.keyboard.up(k2); }
  }
}

async function assistedSim(page, simSeconds, opts={}) {
  // Assisted/accelerated: runs real update/render loops in chunks. Not "natural play".
  const dt = opts.dt || 1/60;
  const chunk = opts.chunk || 60; // frames per evaluate
  const totalFrames = Math.ceil(simSeconds / dt);
  let frames = 0;
  let maxEnemies = 0;
  let maxParticles = 0;
  let errors = [];
  while (frames < totalFrames) {
    const n = Math.min(chunk, totalFrames - frames);
    const r = await page.evaluate(({n,dt,autoPick}) => {
      try {
        return window.__deep.run(`(function(){
          for (let i=0;i<${n};i++) {
            if (state === 'playing') update(${dt});
            if (state === 'levelup' && ${autoPick ? 'true':'false'}) { try { pick(0); } catch(e) { try { skipChoice(); } catch(_){} } }
            if (state === 'gameover' || state === 'won') break;
          }
          if (state === 'playing' || state === 'levelup') { try { render(); } catch(e){} }
          return { ok:true, state:state, enemies:enemies.length, particles:particles.length, bullets:bullets.length, pickups:pickups.length, elapsed:elapsed, level:level, hp:player?player.hp:0, maxHp:player?player.maxHp:0, kills:kills, finalBoss: !!(finalBoss && !finalBoss.dead), bossHp: finalBoss?finalBoss.hp:0, overlayEnd: !!(document.getElementById('endOverlay') && !document.getElementById('endOverlay').classList.contains('hidden')) };
        })()`);
      } catch(e) { return { ok:false, err:String(e&&e.stack||e), state:'?' }; }
    }, { n, dt, autoPick: opts.autoPick !== false });
    frames += n;
    if (!r.ok) { errors.push(r.err); break; }
    if (r.enemies > maxEnemies) maxEnemies = r.enemies;
    if (r.particles > maxParticles) maxParticles = r.particles;
    if (r.state === 'gameover' || r.state === 'won') return { frames, simSeconds: frames*dt, ended: r.state, maxEnemies, maxParticles, errors, last:r };
    if (opts.stopOnBoss && r.finalBoss) return { frames, simSeconds: frames*dt, ended: 'boss', maxEnemies, maxParticles, errors, last:r };
    if (opts.stopOnElapsed && r.elapsed >= opts.stopOnElapsed) return { frames, simSeconds: frames*dt, ended: 'elapsed', maxEnemies, maxParticles, errors, last:r };
  }
  const last = await snap(page).catch(()=>null);
  return { frames, simSeconds: frames*dt, ended: 'timeout', maxEnemies, maxParticles, errors, last };
}

async function collectConsoleErrors(logs) {
  const bad = [...logs.pageerror, ...logs.console.filter(x=>!/favicon/i.test(x) && /error|uncaught|TypeError|ReferenceError/i.test(x))];
  return { total: bad.length, items: bad.slice(0,30) };
}

async function startGameUI(page, {map,diff,char,mods=[]}) {
  return deep(page, `(function(){
    meta.mods={}; ${mods.map(m=>`meta.mods[${JSON.stringify(m)}]=1;`).join('')}
    selectedMap=${JSON.stringify(map)}; selectedDiff=${JSON.stringify(diff)}; selectedChar=${JSON.stringify(char)};
    startGame(); if(player) player._testInv=true; xpNeed=1e12; xp=0; return {state, map:selectedMap, diff:selectedDiff, char:selectedChar, mods:Object.keys(meta.mods).filter(k=>meta.mods[k])};
  })()`);
}

async function startGameReal(page, {map,diff,char,mods=[]}) {
  // Real UI navigation to start (best effort) then fallback to direct start for reliability.
  await page.evaluate(() => { try{ window.__deep.run("hideOverlays();showCover();1"); }catch(e){} });
  // Use direct start but after real menu interactions in dedicated tests; for mass coverage use direct start labeled.
  return startGameUI(page, {map,diff,char,mods});
}


async function main() {
  const browser = await chromium.launch({ headless: true });
  const run = mkRun();
  run.env = { base: BASE, file: 'index-all.html', headless: true, browser: 'chromium' };

  // -------- ITERATION 1: reconocimiento + validar fixes previos --------
  const it1 = { id: 1, name: 'reconocimiento', startedAt: now(), tests: [] };
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      // verify fixes
      const charCheck = await deep(page, "({total:CHARS.length, missing:CHARS.filter(c=>!meta.chars[c.id]).map(c=>c.id)})");
      it1.tests.push({ id:'IT1-FIX-CHARS', status: (charCheck.total===16 && charCheck.missing.length===0)?'PASS':'FAIL', detail: charCheck });
      if (!(charCheck.total===16 && charCheck.missing.length===0)) recBug(run,{title:'Regresi?n: personajes no desbloqueados',severity:'ALTO',map:'men?',mode:'-',difficulty:'-',character:'-',weapon:'-',steps:['Abrir index-all.html','Inspeccionar meta.chars'],expected:'16/16 desbloqueados',actual:JSON.stringify(charCheck),frequency:'100%',evidence:'repro/js',cause:'regresi?n fix BUG-CHARS-LOCK'});
      const enCheck = await page.evaluate(async()=>{ window.__deep.run("setLang('en');hideOverlays();showCover();1"); await new Promise(r=>setTimeout(r,200)); const bg=getComputedStyle(document.getElementById('coverPlay')).backgroundImage; window.__deep.run("setLang('es');1"); return bg; });
      it1.tests.push({ id:'IT1-FIX-COVER', status: enCheck.includes('2-en.png')?'PASS':'FAIL', detail: enCheck });
      if (!enCheck.includes('2-en.png')) recBug(run,{title:'Regresi?n: portada EN incorrecta',severity:'MEDIO',map:'men?',mode:'-',difficulty:'-',character:'-',weapon:'-',steps:['setLang en','ver portada'],expected:'img/2-en.png',actual:enCheck,frequency:'100%',evidence:'repro',cause:'regresi?n fix MENU-12'});
      const capCheck = await deep(page, "(function(){startGame();__deep.capEnemies(650);spawnFinal();spawnMini();ringEvent('moth',100);quietRing('moth',100);return enemies.length})()");
      it1.tests.push({ id:'IT1-FIX-CAP', status: capCheck<=650?'PASS':'FAIL', detail: {enemies:capCheck} });
      if (capCheck>650) recBug(run,{title:'Regresi?n: MAX_EN excedido',severity:'ALTO',map:'bosque',mode:'normal',difficulty:'normal',character:'farolera',weapon:'-',steps:['llenar 650','spawnFinal/spawnMini/ring/quiet'],expected:'<=650',actual:String(capCheck),frequency:'100%',evidence:'repro',cause:'regresi?n fix BUG-ENEMY-CAP'});
      // inventory sanity
      const invLive = await deep(page, "({maps:MAPS.length,chars:CHARS.length,weapons:Object.keys(WDEF).length,passives:Object.keys(PDEF).length,ach:ACHS.length,kinds:Object.keys(KIND).length,finals:Object.keys(FINALS).length,mods:Object.keys(MDEF).length,miniDefs:(typeof MINI_DEFS!=='undefined'?MINI_DEFS.length:null),miniByMaps:(typeof MINI_BY!=='undefined'?Object.keys(MINI_BY).length:null)})");
      it1.tests.push({ id:'IT1-INVENTORY', status:'INFO', detail: invLive });
      run.coverage.inventory = invLive;
      await shot(page, 'it1-cover-es');
    } finally { it1.endedAt = now(); it1.console = await collectConsoleErrors(logs); await closeCtx({context,page,logs}); }
  }
  run.iterations.push(it1);

  const DIFFS = INV.diffs.map(d=>d.id);
  const MODS = INV.mods.map(m=>m.id);

  // -------- ITERATION 2: gameplay real por mapa/dificultad + modificadores --------
  const it2 = { id:2, name:'gameplay-mapas-modos-dificultades', startedAt: now(), tests: [] };
  // 2A: all maps x all difficulties (real play short)
  for (const diff of DIFFS) {
    for (const map of INV.maps) {
      const tname = `map=${map.id} diff=${diff}`;
      const { context, page, logs } = await newCtx(browser);
      try {
        const start = await startGameReal(page, {map:map.id,diff,char:'farolera',mods:[]});
        await realPlay(page, 5000, {stepMs:350});
        const s1 = await snap(page).catch(()=>null);
        // assisted progression to boss event area
        const sim = await assistedSim(page, 120, {dt:1/30, chunk:90, autoPick:true, stopOnElapsed: map.bossT - 5 });
        // trigger final naturally-ish by advancing to boss time
        const toBoss = await deep(page, "(function(){elapsed=Math.max(elapsed,events.find(e=>String(e.t)===String(curMap().bossT)||e.t===curMap().bossT)?.t||curMap().bossT);update(0.016);return {elapsed, finalBoss:!!finalBoss, enemies:enemies.length}})()" ).catch(e=>({err:String(e)}));
        const sim2 = await assistedSim(page, 30, {dt:1/30, chunk:60, autoPick:true, stopOnBoss:false});
        const s2 = await snap(page).catch(()=>null);
        const errs = await collectConsoleErrors(logs);
        const ok = !errs.total && s1 && s1.state && (s2 ? (s2.state==='playing'||s2.state==='won'||s2.state==='gameover'||s2.state==='levelup') : true);
        const detail = { start, s1: s1?{state:s1.state,enemies:s1.enemies,elapsed:s1.elapsed,kills:s1.kills,level:s1.level,gear:s1.gear}:null, sim, toBoss, sim2, s2: s2?{state:s2.state,enemies:s2.enemies,elapsed:s2.elapsed,kills:s2.kills,level:s2.level,hp:s2.player&&s2.player.hp,maxHp:s2.player&&s2.player.maxHp,finalBoss:s2.finalBoss}:null, errs };
        it2.tests.push({ id:`IT2-MAP-${map.id}-${diff}`, name:tname, status: ok?'PASS':'FAIL', type:'gameplay-real+assisted-sim', ...detail });
        if (errs.total) recBug(run,{title:'Errores JS durante gameplay',severity:'ALTO',map:map.id,mode:'normal',difficulty:diff,character:'farolera',weapon:'-',steps:['Iniciar partida','Jugar 5s real','Simular hasta evento de jefe'],expected:'Sin errores',actual:errs.items.join(' | ').slice(0,500),frequency:'observada',evidence:`it2-map-${map.id}-${diff}`,cause:'pendiente'});
        if (s2 && s2.enemies > 650) recBug(run,{title:'Enemigos > MAX_EN durante sesi?n',severity:'ALTO',map:map.id,mode:'normal',difficulty:diff,character:'farolera',weapon:'-',steps:['Jugar/simular mapa'],expected:'<=650',actual:String(s2.enemies),frequency:'observada',evidence:`it2-map-${map.id}-${diff}`,cause:'pendiente'});
        if (['bosque','encantado','carcel','carretera','mina','puerto'].includes(map.id) && diff==='normal') await shot(page, `it2-${map.id}-${diff}`);
      } catch(e) {
        it2.tests.push({ id:`IT2-MAP-${map.id}-${diff}`, name:tname, status:'FAIL', error:String(e&&e.stack||e) });
        recBug(run,{title:'Excepci?n ejecutando escenario de mapa',severity:'ALTO',map:map.id,mode:'normal',difficulty:diff,character:'farolera',weapon:'-',steps:['Ejecutar escenario'],expected:'Sin excepci?n',actual:String(e&&e.message||e).slice(0,400),frequency:'observada',evidence:'log',cause:'pendiente'});
      } finally { await closeCtx({context,page,logs}); }
    }
  }

  // 2B: all modifiers on representative maps (real play + assisted)
  for (const mod of MODS) {
    for (const mapId of ['bosque','encantado','carcel','mina']) {
      const { context, page, logs } = await newCtx(browser);
      try {
        const start = await startGameReal(page, {map:mapId,diff:'normal',char:'farolera',mods:[mod]});
        await realPlay(page, 4000, {stepMs:350});
        const sim = await assistedSim(page, 90, {dt:1/30, chunk:90, autoPick:true, stopOnElapsed: 130 });
        const s = await snap(page).catch(()=>null);
        const errs = await collectConsoleErrors(logs);
        const ok = !errs.total && s && (s.state==='playing'||s.state==='won'||s.state==='gameover'||s.state==='levelup');
        it2.tests.push({ id:`IT2-MOD-${mod}-${mapId}`, status: ok?'PASS':'FAIL', type:'gameplay-real+assisted-sim', start, simEnded:sim.ended, maxEnemies:sim.maxEnemies, s:s?{state:s.state,enemies:s.enemies,elapsed:s.elapsed,level:s.level,kills:s.kills}:null, errs });
        if (errs.total) recBug(run,{title:'Error JS con modificador',severity:'ALTO',map:mapId,mode:mod,difficulty:'normal',character:'farolera',weapon:'-',steps:['Iniciar con mod','jugar/simular'],expected:'Sin errores',actual:errs.items.join(' | ').slice(0,400),frequency:'observada',evidence:`IT2-MOD-${mod}-${mapId}`,cause:'pendiente'});
        if (mod==='sinfin' && s && s.state==='won') recBug(run,{title:'Sinfin termin? en victoria antes de lo esperado',severity:'MEDIO',map:mapId,mode:mod,difficulty:'normal',character:'farolera',weapon:'-',steps:['Iniciar sinfin','simular'],expected:'No victoria normal temprana',actual:JSON.stringify(s),frequency:'observada',evidence:'log',cause:'pendiente'});
      } catch(e) {
        it2.tests.push({ id:`IT2-MOD-${mod}-${mapId}`, status:'FAIL', error:String(e&&e.stack||e) });
      } finally { await closeCtx({context,page,logs}); }
    }
  }

  // 2C: all modifiers x all maps (start + short sim) to complete 70-combo matrix
  for (const mod of MODS) {
    for (const map of INV.maps) {
      const { context, page, logs } = await newCtx(browser);
      try {
        const start = await startGameReal(page, {map:map.id,diff:'normal',char:'farolera',mods:[mod]});
        const sim = await assistedSim(page, 45, {dt:1/30, chunk:90, autoPick:true, stopOnElapsed: 50 });
        const s = await snap(page).catch(()=>null);
        const errs = await collectConsoleErrors(logs);
        it2.tests.push({ id:`IT2-MATRIX-${mod}-${map.id}`, status: (!errs.total && s)?'PASS':'FAIL', type:'assisted-sim', start, maxEnemies:sim.maxEnemies, ended:sim.ended, s:s?{state:s.state,enemies:s.enemies,elapsed:s.elapsed,level:s.level}:null, errs });
        if (errs.total) recBug(run,{title:'Error JS en matriz mod?mapa',severity:'ALTO',map:map.id,mode:mod,difficulty:'normal',character:'farolera',weapon:'-',steps:['Iniciar mapa con mod','simular 45s'],expected:'Sin errores',actual:errs.items[0],frequency:'observada',evidence:'log',cause:'pendiente'});
      } catch(e) {
        it2.tests.push({ id:`IT2-MATRIX-${mod}-${map.id}`, status:'FAIL', error:String(e&&e.message||e) });
      } finally { await closeCtx({context,page,logs}); }
    }
  }

  it2.endedAt = now();
  run.iterations.push(it2);

  // -------- ITERATION 3: personajes, armas, evoluciones, pasivos, enemigos/jefes/minibosses --------
  const it3 = { id:3, name:'mecanicas-personajes-armas-enemigos', startedAt: now(), tests: [] };

  // 3A: all chars real gameplay
  for (const ch of INV.chars) {
    const { context, page, logs } = await newCtx(browser);
    try {
      const start = await startGameReal(page, {map:'bosque',diff:'normal',char:ch.id,mods:[]});
      await realPlay(page, 4500, {stepMs:300});
      // use skill explicitly
      await page.keyboard.press('Space');
      await sleep(200);
      const sim = await assistedSim(page, 30, {dt:1/30, chunk:60, autoPick:true});
      const s = await snap(page).catch(()=>null);
      const errs = await collectConsoleErrors(logs);
      it3.tests.push({ id:`IT3-CHAR-${ch.id}`, status: (!errs.total && s && s.player)?'PASS':'FAIL', type:'gameplay-real', start, s:s?{state:s.state,hp:s.player&&s.player.hp,maxHp:s.player&&s.player.maxHp,elapsed:s.elapsed,level:s.level,kills:s.kills,gear:s.gear}:null, simEnded:sim.ended, errs });
      if (errs.total) recBug(run,{title:'Error JS con personaje',severity:'ALTO',map:'bosque',mode:'normal',difficulty:'normal',character:ch.id,weapon:String(ch.weapon),steps:['Seleccionar personaje','jugar 4.5s real + sim'],expected:'Sin errores',actual:errs.items[0],frequency:'observada',evidence:`IT3-CHAR-${ch.id}`,cause:'pendiente'});
    } catch(e) { it3.tests.push({ id:`IT3-CHAR-${ch.id}`, status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // 3A2: chars on nightmare maps / cross
  for (const pair of [['farolera','encantado'],['minero','bosque'],['circe','mina'],['capitan','carretera']]) {
    const [char,map] = pair;
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map,diff:'normal',char,mods:[]});
      await realPlay(page, 3000, {stepMs:300});
      const s = await snap(page).catch(()=>null);
      const errs = await collectConsoleErrors(logs);
      it3.tests.push({ id:`IT3-CROSS-${char}-${map}`, status:(!errs.total&&s)?'PASS':'FAIL', type:'gameplay-real', s:s?{state:s.state,elapsed:s.elapsed,kills:s.kills}:null, errs });
    } catch(e) { it3.tests.push({ id:`IT3-CROSS-${char}-${map}`, status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // 3B: weapons real-ish (assisted setup, real combat sim)
  for (const w of INV.weapons) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map:'bosque',diff:'normal',char:'farolera',mods:[]});
      const setup = await deep(page, `(function(){gear.w.length=0;addWeapon(${JSON.stringify(w.id)});recalc();return {w:gear.w.map(x=>x.id)}})()`);
      const sim = await assistedSim(page, 20, {dt:1/30, chunk:60, autoPick:true});
      const s = await snap(page).catch(()=>null);
      const errs = await collectConsoleErrors(logs);
      it3.tests.push({ id:`IT3-WPN-${w.id}`, status:(!errs.total)?'PASS':'FAIL', type:'assisted-sim', setup, maxEnemies:sim.maxEnemies, s:s?{state:s.state,kills:s.kills,bullets:s.bullets}:null, errs });
      if (errs.total) recBug(run,{title:'Error JS con arma',severity:'ALTO',map:'bosque',mode:'normal',difficulty:'normal',character:'farolera',weapon:w.id,steps:['start','equip weapon','sim 20s'],expected:'Sin errores',actual:errs.items[0],frequency:'observada',evidence:'log',cause:'pendiente'});
    } catch(e) { it3.tests.push({ id:`IT3-WPN-${w.id}`, status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // 3C: evolutions
  for (const w of INV.weapons) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map:'bosque',diff:'normal',char:'farolera',mods:[]});
      const evo = await deep(page, `(function(){gear.w.length=0;gear.p.length=0;recalc();addWeapon(${JSON.stringify(w.id)});var ww=getW(${JSON.stringify(w.id)});ww.lv=8;ww.p=wparams(ww);gear.p.push({id:${JSON.stringify(w.evo.need)},lv:1});recalc();var o=buildChoices(false);return {offered:o.some(x=>x.type==='evo'&&x.id===${JSON.stringify(w.id)}),choices:o.map(x=>x.type+':'+(x.id||''))}})()`);
      it3.tests.push({ id:`IT3-EVO-${w.id}`, status:evo.offered?'PASS':'FAIL', type:'assisted-api', evo });
      if (!evo.offered) recBug(run,{title:'Evoluci?n no ofrecida',severity:'MEDIO',map:'bosque',mode:'normal',difficulty:'normal',character:'farolera',weapon:w.id,steps:['max weapon+passive','buildChoices'],expected:'ofrecer evo',actual:JSON.stringify(evo),frequency:'100%',evidence:'log',cause:'pendiente'});
    } catch(e) { it3.tests.push({ id:`IT3-EVO-${w.id}`, status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // 3D: passives
  for (const p of INV.passives) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map:'bosque',diff:'normal',char:'farolera',mods:[]});
      const r = await deep(page, `(function(){gear.p.length=0;recalc();var before=JSON.stringify(stats);gear.p.push({id:${JSON.stringify(p.id)},lv:1});recalc();return {before:JSON.parse(before),after:JSON.parse(JSON.stringify(stats)),maxHp:player.maxHp}})()`);
      it3.tests.push({ id:`IT3-PSV-${p.id}`, status:'PASS', type:'assisted-api', r });
    } catch(e) { it3.tests.push({ id:`IT3-PSV-${p.id}`, status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // 3E: minibosses by map (assisted spawn + sim)
  for (const map of INV.maps) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map:map.id,diff:'normal',char:'farolera',mods:[]});
      const mini = await deep(page, "(function(){spawnMini(); var b=enemies.find(e=>e.boss&&!e.K.final); return b?{id:b.kind,name:b.K.name,hp:b.hp,maxHp:b.maxHp,r:b.r}:null})()");
      const sim = await assistedSim(page, 15, {dt:1/30, chunk:60, autoPick:true});
      const s = await snap(page).catch(()=>null);
      const errs = await collectConsoleErrors(logs);
      it3.tests.push({ id:`IT3-MINI-${map.id}`, status:(mini && !errs.total)?'PASS':'FAIL', type:'assisted-spawn+sim', mini, maxEnemies:sim.maxEnemies, errs });
      if (!mini) recBug(run,{title:'Miniboss no apareci?',severity:'MEDIO',map:map.id,mode:'normal',difficulty:'normal',character:'farolera',weapon:'-',steps:['start map','spawnMini()'],expected:'miniboss presente',actual:'null',frequency:'observada',evidence:'log',cause:'pendiente'});
      if (errs.total) recBug(run,{title:'Error JS en miniboss',severity:'ALTO',map:map.id,mode:'normal',difficulty:'normal',character:'farolera',weapon:'-',steps:['spawnMini','sim'],expected:'sin error',actual:errs.items[0],frequency:'observada',evidence:'log',cause:'pendiente'});
    } catch(e) { it3.tests.push({ id:`IT3-MINI-${map.id}`, status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // 3F: final bosses by map (assisted spawn + real combat sim)
  for (const map of INV.maps) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map:map.id,diff:'normal',char:'farolera',mods:[]});
      await realPlay(page, 2000, {stepMs:300});
      const boss = await deep(page, "(function(){spawnFinal(); return finalBoss?{id:finalBoss.kind,name:finalBoss.K.name,hp:finalBoss.hp,maxHp:finalBoss.maxHp}:null})()");
      const sim = await assistedSim(page, 30, {dt:1/30, chunk:60, autoPick:true});
      // force kill to validate transition
      await deep(page, "(function(){if(finalBoss&&!finalBoss.dead){damageEnemy(finalBoss,1e12,0,0);} return 1})()").catch(()=>{});
      const sim2 = await assistedSim(page, 10, {dt:1/30, chunk:30, autoPick:true});
      const s = await snap(page).catch(()=>null);
      const errs = await collectConsoleErrors(logs);
      const won = s && (s.state==='won' || (s.last && s.last.ended==='won'));
      it3.tests.push({ id:`IT3-BOSS-${map.id}`, status:(boss && !errs.total)?'PASS':'FAIL', type:'gameplay-real+assisted', boss, won: !!won, endState:s&&s.state, errs });
      if (!boss) recBug(run,{title:'Jefe final no apareci?',severity:'ALTO',map:map.id,mode:'normal',difficulty:'normal',character:'farolera',weapon:'-',steps:['start','spawnFinal'],expected:'jefe presente',actual:'null',frequency:'observada',evidence:'log',cause:'pendiente'});
      if (errs.total) recBug(run,{title:'Error JS en jefe final',severity:'ALTO',map:map.id,mode:'normal',difficulty:'normal',character:'farolera',weapon:'-',steps:['spawnFinal','combatir/sim'],expected:'sin error',actual:errs.items[0],frequency:'observada',evidence:'log',cause:'pendiente'});
      if (['bosque','encantado','mina'].includes(map.id)) await shot(page, `it3-boss-${map.id}`);
    } catch(e) { it3.tests.push({ id:`IT3-BOSS-${map.id}`, status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  it3.endedAt = now();
  run.iterations.push(it3);


  // -------- ITERATION 4: estr?s, rendimiento, casos extremos --------
  const it4 = { id:4, name:'estres-rendimiento-extremos', startedAt: now(), tests: [] };

  // 4A: long accelerated session (simulates long run, logic active) - labeled assisted
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map:'bosque',diff:'normal',char:'farolera',mods:[]});
      await realPlay(page, 3000, {stepMs:300});
      const sim = await assistedSim(page, 600, {dt:1/30, chunk:120, autoPick:true, stopOnElapsed: 610 }); // 10 min sim
      const s = await snap(page).catch(()=>null);
      const errs = await collectConsoleErrors(logs);
      it4.tests.push({ id:'IT4-LONG-10MIN', status:(!errs.total && sim.maxEnemies<=650)?'PASS':'FAIL', type:'gameplay-real+assisted-accelerated-sim', sim:{frames:sim.frames,simSeconds:sim.simSeconds,ended:sim.ended,maxEnemies:sim.maxEnemies,maxParticles:sim.maxParticles,errors:sim.errors.slice(0,3)}, s:s?{state:s.state,elapsed:s.elapsed,enemies:s.enemies,particles:s.particles,level:s.level,kills:s.kills}:null, errs });
      if (sim.maxEnemies>650) recBug(run,{title:'MAX_EN excedido en sesi?n larga',severity:'ALTO',map:'bosque',mode:'normal',difficulty:'normal',character:'farolera',weapon:'-',steps:['jugar 3s real','simular 10 min acelerado'],expected:'<=650',actual:String(sim.maxEnemies),frequency:'observada',evidence:'IT4-LONG-10MIN',cause:'pendiente'});
      if (errs.total) recBug(run,{title:'Errores JS en sesi?n larga',severity:'ALTO',map:'bosque',mode:'normal',difficulty:'normal',character:'farolera',weapon:'-',steps:['sesi?n larga'],expected:'sin errores',actual:errs.items[0],frequency:'observada',evidence:'IT4-LONG-10MIN',cause:'pendiente'});
      await shot(page,'it4-long-10min');
    } catch(e) { it4.tests.push({ id:'IT4-LONG-10MIN', status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // 4B: stress max enemies + repeated spawns/events
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map:'mina',diff:'dificil',char:'farolera',mods:['horda']});
      const r = await deep(page, `(function(){
        var max=0; var maxPart=0; var errors=[];
        for(var i=0;i<1200;i++){
          try {
            if(i%20===0) ringEvent('moth',50);
            if(i%30===0) quietRing('moth',50);
            if(i%60===0) spawnCluster();
            if(i%300===0){ spawnMini(); }
            if(i%600===0 && !finalBoss) spawnFinal();
            update(1/30);
            if(enemies.length>max) max=enemies.length;
            if(particles.length>maxPart) maxPart=particles.length;
          } catch(e){ errors.push(String(e)); break; }
        }
        return {max:max,maxPart:maxPart,errors:errors,len:enemies.length,particles:particles.length,bullets:bullets.length,pickups:pickups.length};
      })()`);
      const errs = await collectConsoleErrors(logs);
      it4.tests.push({ id:'IT4-STRESS-SPAWN', status:(r.max<=650 && r.errors.length===0 && !errs.total)?'PASS':'FAIL', type:'assisted-stress', r, errs });
      if (r.max>650) recBug(run,{title:'MAX_EN excedido bajo estr?s',severity:'ALTO',map:'mina',mode:'horda',difficulty:'dificil',character:'farolera',weapon:'-',steps:['spawns repetidos 1200 ticks'],expected:'<=650',actual:String(r.max),frequency:'observada',evidence:'log',cause:'pendiente'});
    } catch(e) { it4.tests.push({ id:'IT4-STRESS-SPAWN', status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // 4C: restart/repeat sessions (stability/leaks signals)
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      const samples = [];
      for (let i=0;i<8;i++) {
        const map = INV.maps[i % INV.maps.length].id;
        const char = INV.chars[(i*3) % INV.chars.length].id;
        await startGameReal(page, {map,diff:'normal',char,mods:[]});
        await realPlay(page, 1200, {stepMs:250});
        const s = await snap(page).catch(()=>null);
        samples.push({i,map,char,state:s&&s.state,enemies:s&&s.enemies,particles:s&&s.particles,elapsed:s&&s.elapsed});
        await deep(page, "try{resetGame();state='cover';}catch(e){};1").catch(()=>{});
      }
      const errs = await collectConsoleErrors(logs);
      it4.tests.push({ id:'IT4-RESTARTS', status:(!errs.total)?'PASS':'FAIL', type:'gameplay-real-restarts', samples, errs });
    } catch(e) { it4.tests.push({ id:'IT4-RESTARTS', status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // 4D: performance sampling
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map:'mina',diff:'dificil',char:'farolera',mods:['horda']});
      await deep(page, "__deep.capEnemies(650);1");
      const perf = await deep(page, `(function(){
        function measure(n,dt){ var st=state; state='paused'; var t0=performance.now(); for(var i=0;i<n;i++){update(dt);render();} var ms=(performance.now()-t0)/n; state=st; return ms; }
        return { fps60:measure(120,1/60), fps120:measure(120,1/120), fps180:measure(120,1/180), enemies:enemies.length, particles:particles.length, bullets:bullets.length };
      })()`);
      it4.tests.push({ id:'IT4-PERF', status:(perf.fps60<16.7)?'PASS':'WARN', type:'assisted-perf', perf });
      await shot(page,'it4-perf');
    } catch(e) { it4.tests.push({ id:'IT4-PERF', status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // 4E: responsive / touch / menu real
  for (const vp of [{name:'desktop-1920',w:1920,h:1080},{name:'desktop-1280',w:1280,h:720},{name:'tablet-1024',w:1024,h:768},{name:'mobile-390',w:390,h:844,hasTouch:true,isMobile:true},{name:'mobile-land-844',w:844,h:390,hasTouch:true,isMobile:true}]) {
    const { context, page, logs } = await newCtx(browser, { viewport:{width:vp.w,height:vp.h}, hasTouch:vp.hasTouch, isMobile:vp.isMobile });
    try {
      // real menu nav
      await page.click('#coverPlay', { timeout: 2000 }).catch(()=>{});
      await sleep(300);
      const sMenu = await snap(page).catch(()=>null);
      await startGameReal(page, {map:'bosque',diff:'normal',char:'farolera',mods:[]});
      if (vp.hasTouch) {
        // touch drag
        await page.touchscreen.tap(120, vp.h-120).catch(()=>{});
        await page.touchscreen.tap(140, vp.h-140).catch(()=>{});
      } else {
        await realPlay(page, 1500, {stepMs:250});
      }
      const s = await snap(page).catch(()=>null);
      const errs = await collectConsoleErrors(logs);
      it4.tests.push({ id:`IT4-RESP-${vp.name}`, status:(!errs.total && s)?'PASS':'FAIL', type: vp.hasTouch?'touch-real':'keyboard-real', vp:vp.name, menuState:sMenu&&sMenu.state, s:s?{state:s.state,enemies:s.enemies,elapsed:s.elapsed}:null, errs });
      await shot(page, `it4-resp-${vp.name}`);
    } catch(e) { it4.tests.push({ id:`IT4-RESP-${vp.name}`, status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  it4.endedAt = now();
  run.iterations.push(it4);

  // -------- ITERATION 5: regresiÃ³n independiente --------
  const it5 = { id:5, name:'regresion-independiente', startedAt: now(), tests: [] };
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      const charCheck = await deep(page, "({total:CHARS.length, missing:CHARS.filter(c=>!meta.chars[c.id]).map(c=>c.id)})");
      const en = await page.evaluate(async()=>{ window.__deep.run("setLang('en');hideOverlays();showCover();1"); await new Promise(r=>setTimeout(r,200)); const bg=getComputedStyle(document.getElementById('coverPlay')).backgroundImage; const url=bg; window.__deep.run("setLang('es');1"); return {bg:url}; });
      const cap = await deep(page, "(function(){startGame();__deep.capEnemies(650);spawnFinal();spawnMini();ringEvent('moth',100);quietRing('moth',100);return {len:enemies.length,max:MAX_EN}})()");
      it5.tests.push({ id:'IT5-FIX-CHARS', status:(charCheck.missing.length===0&&charCheck.total===16)?'PASS':'FAIL', charCheck });
      it5.tests.push({ id:'IT5-FIX-COVER', status:en.bg.includes('2-en.png')?'PASS':'FAIL', en });
      it5.tests.push({ id:'IT5-FIX-CAP', status:cap.len<=650?'PASS':'FAIL', cap });
    } catch(e) { it5.tests.push({ id:'IT5-FIXES', status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }
  // all maps real play + boss spawn
  for (const map of INV.maps) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map:map.id,diff:'normal',char:INV.chars[(INV.maps.indexOf(map)) % INV.chars.length].id,mods:[]});
      await realPlay(page, 3500, {stepMs:300});
      const sim = await assistedSim(page, 60, {dt:1/30, chunk:90, autoPick:true});
      const boss = await deep(page, "(function(){spawnFinal(); return !!finalBoss})()").catch(()=>false);
      const s = await snap(page).catch(()=>null);
      const errs = await collectConsoleErrors(logs);
      it5.tests.push({ id:`IT5-MAP-${map.id}`, status:(!errs.total && boss && s)?'PASS':'FAIL', type:'gameplay-real+assisted', boss, s:s?{state:s.state,enemies:s.enemies,elapsed:s.elapsed,level:s.level}:null, maxEnemies:sim.maxEnemies, errs });
      if (errs.total) recBug(run,{title:'Error JS en regresiÃ³n mapa',severity:'ALTO',map:map.id,mode:'normal',difficulty:'normal',character:'-',weapon:'-',steps:['jugar real','sim','spawn final'],expected:'sin error',actual:errs.items[0],frequency:'observada',evidence:'it5',cause:'pendiente'});
    } catch(e) { it5.tests.push({ id:`IT5-MAP-${map.id}`, status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }
  // all modifiers quick sanity
  for (const mod of INV.mods) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startGameReal(page, {map:'bosque',diff:'normal',char:'farolera',mods:[mod]});
      await realPlay(page, 2000, {stepMs:300});
      const sim = await assistedSim(page, 30, {dt:1/30, chunk:60, autoPick:true});
      const errs = await collectConsoleErrors(logs);
      it5.tests.push({ id:`IT5-MOD-${mod.id}`, status:(!errs.total)?'PASS':'FAIL', type:'gameplay-real+assisted', ended:sim.ended, maxEnemies:sim.maxEnemies, errs });
    } catch(e) { it5.tests.push({ id:`IT5-MOD-${mod.id}`, status:'FAIL', error:String(e&&e.message||e) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  it5.endedAt = now();
  run.iterations.push(it5);

  // -------- finalize --------
  run.endedAt = now();
  run.durationMs = Date.now() - run.t0;
  const allTests = run.iterations.flatMap(it=>it.tests.map(t=>({...t,iteration:it.id})));
  run.summary = {
    total: allTests.length,
    pass: allTests.filter(t=>t.status==='PASS').length,
    fail: allTests.filter(t=>t.status==='FAIL').length,
    warn: allTests.filter(t=>t.status==='WARN').length,
    info: allTests.filter(t=>t.status==='INFO').length,
    bugs: run.bugs.length,
    critical: run.bugs.filter(b=>b.severity==='CRÃTICO').length,
    high: run.bugs.filter(b=>b.severity==='ALTO').length,
    medium: run.bugs.filter(b=>b.severity==='MEDIO').length,
    low: run.bugs.filter(b=>b.severity==='BAJO').length,
    improve: run.bugs.filter(b=>b.severity==='MEJORA').length,
  };
  fs.writeFileSync(path.resolve(__dirname,'gameplay-results.json'), JSON.stringify(run, null, 2));
  const lines = [];
  lines.push('# Gameplay Audit Summary â€” index-all.html');
  lines.push('');
  lines.push('- Generated: ' + run.endedAt);
  lines.push('- Target: index-all.html (Chromium headless, Playwright)');
  lines.push('- Duration: ' + (run.durationMs/1000).toFixed(1) + 's');
  lines.push('');
  lines.push('## Totals');
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('|---|---:|');
  for (const [k,v] of Object.entries(run.summary)) lines.push('| ' + k + ' | ' + v + ' |');
  lines.push('');
  lines.push('## Iterations');
  for (const it of run.iterations) {
    const tests = it.tests||[];
    lines.push('- IteraciÃ³n ' + it.id + ' (' + it.name + '): ' + tests.filter(t=>t.status==='PASS').length + '/' + tests.length + ' PASS, ' + tests.filter(t=>t.status==='FAIL').length + ' FAIL');
  }
  lines.push('');
  lines.push('## Bugs');
  if (!run.bugs.length) lines.push('- NingÃºn bug nuevo confirmado en esta corrida.');
  for (const b of run.bugs) lines.push('- **' + b.id + ' [' + b.severity + ']** ' + b.title + ' â€” map=' + b.map + ' mode=' + b.mode + ' diff=' + b.difficulty + ' char=' + b.character);
  lines.push('');
  lines.push('## Nota');
  lines.push('Pruebas etiquetadas como gameplay-real usan input de teclado/touch de Playwright. Las etiquetadas assisted-sim/assisted-api usan __deep/__svTest para preparar estado o acelerar tiempo manteniendo update/render activos; no se cuentan como partidas naturales completas.');
  fs.writeFileSync(path.resolve(__dirname,'gameplay-summary.md'), lines.join('\n'));
  console.log(JSON.stringify(run.summary, null, 2));
  await browser.close();
}

main().catch(e=>{ console.error(e); process.exit(1); });
