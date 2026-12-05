const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { BASE, deep, snap, shot } = require('./lib');

const OUT_DIR = path.resolve(__dirname, 'gameplay-evidencias', 'phase3');
fs.mkdirSync(OUT_DIR, { recursive: true });
const INV = require('./inventory.json');
const now = () => new Date().toISOString();
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function newCtx(browser, opts = {}) {
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 720 }, hasTouch: !!opts.hasTouch, isMobile: !!opts.isMobile });
  await context.addInitScript(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} window.__rejections = []; window.__errlog = []; addEventListener('unhandledrejection', e => { try { window.__rejections.push(String(e.reason && e.reason.stack || e.reason)); } catch (_) {} }); window.addEventListener('error', e => { try { window.__errlog.push(String(e.message || e)); } catch (_) {} }); });
  const page = await context.newPage();
  const logs = { console: [], pageerror: [], requestfailed: [] };
  page.on('console', m => { if (['error', 'assert', 'warning'].includes(m.type())) logs.console.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', e => logs.pageerror.push(String(e && e.stack || e)));
  page.on('requestfailed', r => { if (!/favicon/i.test(r.url())) logs.requestfailed.push(r.url() + ' :: ' + (r.failure() && r.failure().errorText)); });
  await page.goto(`${BASE}/index-all.html?test=1&deep=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__svTest && window.__deep, null, { timeout: 20000 });
  await page.waitForTimeout(300);
  return { context, page, logs };
}
async function closeCtx(c) { try { await c.context.close(); } catch (e) {} }
function errs(logs) { const bad = [...logs.pageerror, ...logs.console.filter(x => !/favicon/i.test(x) && /error|uncaught|TypeError|ReferenceError/i.test(x))]; return { total: bad.length, items: bad.slice(0, 30) }; }
function push(arr, t) { arr.push(t); console.log(`[${t.status}] ${t.id}`); }
function save(out) { fs.writeFileSync(path.resolve(__dirname, 'gameplay-phase3-results.json'), JSON.stringify(out, null, 2)); }

async function realPlay(page, ms, opts = {}) {
  const end = Date.now() + ms;
  const keys = ['w', 'a', 's', 'd'];
  let ki = 0, lastSkill = 0;
  while (Date.now() < end) {
    const lvl = await page.evaluate(() => { const el = document.getElementById('lvlOverlay'); return el && !el.classList.contains('hidden'); }).catch(() => false);
    if (lvl) { try { await page.click('#lvlCards .card:first-child', { timeout: 500 }); } catch (e) { try { await page.keyboard.press('Space'); } catch (_) {} } await sleep(150); continue; }
    const ended = await page.evaluate(() => { const el = document.getElementById('endOverlay'); return el && !el.classList.contains('hidden'); }).catch(() => false);
    if (ended) break;
    const k = keys[ki % keys.length]; ki++;
    await page.keyboard.down(k); await sleep(opts.stepMs || 420); await page.keyboard.up(k);
    if (Date.now() - lastSkill > (opts.skillMs || 2600)) { try { await page.keyboard.press('Space'); } catch (_) {} lastSkill = Date.now(); }
    if (ki % 2 === 0) { const k2 = keys[(ki + 1) % keys.length]; await page.keyboard.down(k2); await sleep(120); await page.keyboard.up(k2); }
  }
}

async function assistedSim(page, simSeconds, opts = {}) {
  const dt = opts.dt || 1 / 60; const chunk = opts.chunk || 60; const totalFrames = Math.ceil(simSeconds / dt);
  let frames = 0, maxEnemies = 0, maxParticles = 0, errors = [];
  while (frames < totalFrames) {
    const n = Math.min(chunk, totalFrames - frames);
    const r = await page.evaluate(({ n, dt, autoPick }) => {
      try {
        return window.__deep.run(`(function(){ for(let i=0;i<${n};i++){ if(state==='playing') update(${dt}); if(state==='levelup'&&${autoPick ? 'true' : 'false'}){try{pick(0)}catch(e){try{skipChoice()}catch(_){}}} if(state==='gameover'||state==='won') break; } if(state==='playing'||state==='levelup'){try{render()}catch(e){}} return {ok:true,state:state,enemies:enemies.length,particles:particles.length,bullets:bullets.length,pickups:pickups.length,elapsed:elapsed,level:level,hp:player?player.hp:0,maxHp:player?player.maxHp:0,kills:kills,finalBoss:!!(finalBoss&&!finalBoss.dead)}; })()`);
      } catch (e) { return { ok: false, err: String(e && e.stack || e), state: '?' }; }
    }, { n, dt, autoPick: opts.autoPick !== false });
    frames += n;
    if (!r.ok) { errors.push(r.err); break; }
    if (r.enemies > maxEnemies) maxEnemies = r.enemies;
    if (r.particles > maxParticles) maxParticles = r.particles;
    if (r.state === 'gameover' || r.state === 'won') return { frames, simSeconds: frames * dt, ended: r.state, maxEnemies, maxParticles, errors, last: r };
    if (opts.stopOnElapsed && r.elapsed >= opts.stopOnElapsed) return { frames, simSeconds: frames * dt, ended: 'elapsed', maxEnemies, maxParticles, errors, last: r };
  }
  const last = await snap(page).catch(() => null);
  return { frames, simSeconds: frames * dt, ended: 'timeout', maxEnemies, maxParticles, errors, last };
}

async function startRun(page, { map = 'bosque', diff = 'normal', char = 'farolera', mods = [], inv = true }) {
  return deep(page, `(function(){ meta.mods={}; ${mods.map(m => `meta.mods[${JSON.stringify(m)}]=1;`).join('')} selectedMap=${JSON.stringify(map)}; selectedDiff=${JSON.stringify(diff)}; selectedChar=${JSON.stringify(char)}; startGame(); if(player) player._testInv=${inv ? 'true' : 'false'}; xpNeed=1e12; xp=0; return {state, map:selectedMap, diff:selectedDiff, char:selectedChar}; })()`);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const out = { startedAt: now(), rounds: [], bugs: [], notes: [], versionCheck: {} };
  save(out);

  // version/fixes check
  const { context: c0, page: p0, logs: l0 } = await newCtx(browser);
  out.versionCheck.indexAll = await deep(p0, `(function(){ return {hasPushEnemyCritical: typeof pushEnemyCritical==='function', hasPushEnemy: typeof pushEnemy==='function', maxEn: MAX_EN, metaKey:META_KEY, chars:CHARS.length, unlocked:CHARS.filter(c=>meta.chars[c.id]).length}; })()`);
  out.versionCheck.coverEN = await p0.evaluate(async()=>{ window.__deep.run("setLang('en');hideOverlays();showCover();1"); await new Promise(r=>setTimeout(r,200)); const bg=getComputedStyle(document.getElementById('coverPlay')).backgroundImage; window.__deep.run("setLang('es');1"); return bg; });
  await closeCtx({context:c0,page:p0,logs:l0});
  save(out);

  // Round 1: natural combat / enemy behavior sampling
  const R1 = { id:'R1', name:'combate-natural-ia-familias', startedAt: now(), tests: [] };
  const mapsSample = ['bosque','desierto','selva','frondoso','encantado','ciudad','carcel','carretera','puerto','mina'];
  for (const map of mapsSample) {
    const { context, page, logs } = await newCtx(browser);
    try {
      const char = INV.chars[(mapsSample.indexOf(map)) % INV.chars.length].id;
      await startRun(page, { map, diff:'normal', char, mods:[], inv:false }); // real vulnerability
      const t0 = Date.now();
      await realPlay(page, 12000, { stepMs: 380, skillMs: 2200 }); // 12s real
      const realMs = Date.now() - t0;
      const sample = await deep(page, `(function(){
        const enemiesNear = enemies.filter(e=>Math.hypot(e.x-player.x,e.y-player.y)<220).length;
        const stuck = enemies.filter(e=>e.sp && e.sp>0 && Math.hypot((e.vx||0),(e.vy||0))===0).length; // rough
        const deadActive = enemies.filter(e=>e.dead).length;
        return {state,elapsed,level,kills,enemies:enemies.length,enemiesNear,deadActive,particles:particles.length,bullets:bullets.length,pickups:pickups.length,hp:player.hp,maxHp:player.maxHp,maxEn:MAX_EN};
      })()`);
      const e = errs(logs);
      push(R1.tests, { id:`R1-NAT-${map}`, status:e.total===0 && sample.enemies<=650 ? 'PASS':'FAIL', type:'gameplay-real', map, char, realMs, sample, errs:e });
      await shot(page, `phase3-r1-${map}`);
    } catch (err) { push(R1.tests, { id:`R1-NAT-${map}`, status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({context,page,logs}); }
  }
  R1.endedAt = now(); out.rounds.push(R1); save(out);

  // Round 2: miniboss/boss combat natural-ish + evolutions + skills
  const R2 = { id:'R2', name:'miniboss-boss-evoluciones-habilidades', startedAt: now(), tests: [] };
  // miniboss combat (30)
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      const miniBy = await deep(page, `(function(){ const o={}; for(const [map,arr] of Object.entries(MINI_BY)){ o[map]=arr.map(x=>({id:x.id, pats:x.pats||[]})); } return o; })()`);
      for (const [map, arr] of Object.entries(miniBy)) {
        for (const m of arr) {
          const r = await deep(page, `(function(){
            try {
              selectedMap=${JSON.stringify(map)}; selectedDiff='normal'; selectedChar='farolera'; startGame(); player._testInv=false; xpNeed=1e12; xp=0;
              // give some weapon
              gear.w.length=0; gear.p.length=0; recalc(); addWeapon('spark'); recalc();
              const q=MINI_BY[${JSON.stringify(map)}].find(x=>x.id===${JSON.stringify(m.id)});
              const [x,y]=ringPos(60); const e=makeEnemy(q.id,x,y); e.pats=q.pats||[]; const pushed=!!pushEnemyCritical(e);
              const before={pushed,id:e.kind,name:e.K&&e.K.name,hp:e.hp,maxHp:e.maxHp,r:e.r};
              // simulate combat: player near, natural update, no forced kill until later
              let hitPlayer=0; let hpSamples=[]; let sawBoss=false;
              for(let i=0;i<600;i++){
                // move player toward boss
                const dx=e.x-player.x, dy=e.y-player.y, d=Math.hypot(dx,dy)||1;
                player.x += dx/d*1.2; player.y += dy/d*1.2;
                const hpBefore=player.hp;
                update(1/60);
                if(player.hp < hpBefore) hitPlayer++;
                if(i%120===0) hpSamples.push({i,hp:e.hp,dead:e.dead,playerHp:player.hp,dist:Math.hypot(e.x-player.x,e.y-player.y)});
                if(e.dead){ sawBoss=true; break; }
              }
              const afterNatural={dead:e.dead,hp:e.hp,hitsOnPlayer:hitPlayer,hpSamples};
              if(!e.dead){ damageEnemy(e,1e12,e.x,e.y); for(let i=0;i<60;i++) update(1/60); }
              const after={dead:e.dead,hp:e.hp,enemies:enemies.length,pickups:pickups.length};
              return {ok:true,before,afterNatural,after};
            } catch(err){ return {ok:false,err:String(err&&err.stack||err)}; }
          })()`);
          const e = errs(logs);
          const status = (r.ok && r.before && r.before.pushed && r.after.dead && e.total===0) ? 'PASS':'FAIL';
          push(R2.tests, { id:`R2-MINI-${map}-${m.id}`, status, type:'assisted-spawn+combat-sim', map, mini:m.id, r, errs:e });
          if (!r.ok || e.total) out.bugs.push({ id:`BUG-P3-MINI-${m.id}`, severity:'ALTO', title:'Error en combate de miniboss', map, where:'index-all.html', alsoInIndexHtml:'pendiente verificación', detail:r.err||e.items[0], repro:'spawn miniboss + sim combat', status:'confirmado' });
        }
      }
      await shot(page,'phase3-r2-minis');
    } finally { await closeCtx({context,page,logs}); }
  }

  // boss combat (10) - natural-ish combat
  for (const map of INV.maps) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startRun(page, { map:map.id, diff:'normal', char:'farolera', mods:[], inv:false });
      await deep(page, `(function(){ gear.w.length=0;gear.p.length=0;recalc(); addWeapon('arco'); addWeapon('fuego'); recalc(); for(const w of gear.w){w.lv=5; w.p=wparams(w);} recalc(); return 1; })()`);
      const boss = await deep(page, `(function(){ spawnFinal(); return finalBoss?{id:finalBoss.kind,name:finalBoss.K.name,hp:finalBoss.hp,maxHp:finalBoss.maxHp}:null; })()`);
      const t0=Date.now();
      await realPlay(page, 8000, { stepMs: 320, skillMs: 2000 });
      const realMs=Date.now()-t0;
      const mid = await deep(page, `(function(){ return {exists:!!(finalBoss&&!finalBoss.dead), hp:finalBoss?finalBoss.hp:0, maxHp:finalBoss?finalBoss.maxHp:0, state, enemies:enemies.length, playerHp:player.hp, elapsed}; })()`);
      // finish boss to test transition
      await deep(page, `(function(){ if(finalBoss&&!finalBoss.dead) damageEnemy(finalBoss,1e12,0,0); return 1; })()`).catch(()=>{});
      await assistedSim(page, 8, { dt:1/30, chunk:30, autoPick:true });
      const end = await deep(page, `(function(){ return {state, won:state==='won', overlay:!!(document.getElementById('endOverlay')&&!document.getElementById('endOverlay').classList.contains('hidden')), enemies:enemies.length}; })()`);
      const e = errs(logs);
      push(R2.tests, { id:`R2-BOSS-${map.id}`, status:(boss && e.total===0)?'PASS':'FAIL', type:'gameplay-real+assisted-finish', map:map.id, boss, realMs, mid, end, errs:e });
      await shot(page, `phase3-r2-boss-${map.id}`);
    } catch (err) { push(R2.tests, { id:`R2-BOSS-${map.id}`, status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // evolutions in real flow (15)
  for (const w of INV.weapons) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startRun(page, { map:'bosque', diff:'normal', char:'farolera', mods:[], inv:true });
      const evo = await deep(page, `(function(){
        try {
          gear.w.length=0;gear.p.length=0;recalc();
          addWeapon(${JSON.stringify(w.id)});
          var ww=getW(${JSON.stringify(w.id)}); ww.lv=8; ww.p=wparams(ww);
          gear.p.push({id:${JSON.stringify(w.evo.need)},lv:1}); recalc();
          var offered=buildChoices(false).some(x=>x.type==='evo'&&x.id===${JSON.stringify(w.id)});
          // force evolution through applyChoice
          if(offered){ applyChoice({type:'evo',id:${JSON.stringify(w.id)}}); }
          const hasEvo = gear.w.some(x=>x.id===${JSON.stringify(w.id)} && x.evo);
          const dup = gear.w.filter(x=>x.id===${JSON.stringify(w.id)}).length;
          return {offered, hasEvo, dup, weapons:gear.w.map(x=>({id:x.id,lv:x.lv,evo:!!x.evo}))};
        } catch(err){ return {ok:false,err:String(err&&err.stack||err)}; }
      })()`);
      // simulate combat after evo
      const sim = await assistedSim(page, 20, { dt:1/30, chunk:60, autoPick:true });
      const e = errs(logs);
      const status = (evo.offered && evo.hasEvo && evo.dup===1 && e.total===0 && sim.errors.length===0) ? 'PASS':'FAIL';
      push(R2.tests, { id:`R2-EVO-${w.id}`, status, type:'assisted-evo+sim', weapon:w.id, evo, sim:{ended:sim.ended,maxEnemies:sim.maxEnemies,errors:sim.errors.slice(0,2)}, errs:e });
      if (status!=='PASS') out.bugs.push({ id:`BUG-P3-EVO-${w.id}`, severity:'MEDIO', title:'Problema en evolución/combate post-evolución', map:'bosque', where:'index-all.html', detail:JSON.stringify(evo).slice(0,300), status:'sospecha' });
    } catch (err) { push(R2.tests, { id:`R2-EVO-${w.id}`, status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({context,page,logs}); }
  }

  // skills 16
  for (const ch of INV.chars) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startRun(page, { map:'bosque', diff:'normal', char:ch.id, mods:[], inv:false });
      await realPlay(page, 2000, { stepMs: 300 });
      // fire skill
      await deep(page, `try{ skillCd=0; useSkill(); 1; }catch(e){ window.__skillErr=String(e); 0; }`);
      await sleep(200);
      await realPlay(page, 1500, { stepMs: 280 });
      const s = await snap(page).catch(()=>null);
      const e = errs(logs);
      push(R2.tests, { id:`R2-SKILL-${ch.id}`, status:(e.total===0 && s)?'PASS':'FAIL', type:'gameplay-real', char:ch.id, s:s?{state:s.state,hp:s.player&&s.player.hp,elapsed:s.elapsed,kills:s.kills}:null, errs:e });
    } catch (err) { push(R2.tests, { id:`R2-SKILL-${ch.id}`, status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({context,page,logs}); }
  }
  R2.endedAt = now(); out.rounds.push(R2); save(out);

  // Round 3: prolonged real normal-speed
  const R3 = { id:'R3', name:'partidas-prolongadas-reales', startedAt: now(), tests: [] };
  const longRuns = [
    { map:'bosque', diff:'normal', char:'farolera', mods:[], ms:180000, label:'3min-clasico' },
    { map:'encantado', diff:'normal', char:'circe', mods:['horda'], ms:180000, label:'3min-pesadilla' },
    { map:'mina', diff:'dificil', char:'minero', mods:['veloz'], ms:300000, label:'5min-mina' },
  ];
  for (const cfg of longRuns) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startRun(page, { map:cfg.map, diff:cfg.diff, char:cfg.char, mods:cfg.mods, inv:false });
      const t0 = Date.now();
      const samples = [];
      const chunk = 30000; // 30s
      let total = 0;
      while (total < cfg.ms) {
        const step = Math.min(chunk, cfg.ms-total);
        await realPlay(page, step, { stepMs: 350, skillMs: 3000 });
        total += step;
        const s = await snap(page).catch(()=>null);
        const mem = await page.evaluate(()=> performance && performance.memory ? {usedJSHeapSize:performance.memory.usedJSHeapSize} : null).catch(()=>null);
        samples.push({ realMs:Date.now()-t0, elapsed:s&&s.elapsed, state:s&&s.state, enemies:s&&s.enemies, particles:s&&s.particles, bullets:s&&s.bullets, pickups:s&&s.pickups, level:s&&s.level, kills:s&&s.kills, hp:s&&s.player&&s.player.hp, maxHp:s&&s.player&&s.player.maxHp, mem });
        if (s && (s.state==='gameover' || s.state==='won')) break;
      }
      const e = errs(logs);
      const maxEnemies = Math.max(0,...samples.map(s=>s.enemies||0));
      push(R3.tests, { id:`R3-LONG-${cfg.label}`, status:(e.total===0 && maxEnemies<=650)?'PASS':'FAIL', type:'gameplay-real-normal-speed', cfg, realMs:Date.now()-t0, maxEnemies, samples, errs:e });
      await shot(page, `phase3-r3-${cfg.label}`);
    } catch (err) { push(R3.tests, { id:`R3-LONG-${cfg.label}`, status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({context,page,logs}); }
  }
  R3.endedAt = now(); out.rounds.push(R3); save(out);

  // Round 4: collisions/geometry/state cleanup
  const R4 = { id:'R4', name:'colisiones-limpieza-estabilidad', startedAt: now(), tests: [] };
  // geometry probes (10 maps)
  for (const map of INV.maps) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startRun(page, { map:map.id, diff:'normal', char:'farolera', mods:[], inv:true });
      const probe = await deep(page, `(function(){
        // move player across map bounds/edges
        const samples=[];
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]]){
          for(let i=0;i<300;i++){ player.x+=dx*2; player.y+=dy*2; update(1/60); }
          samples.push({dx,dy,x:player.x,y:player.y,hp:player.hp,enemies:enemies.length});
        }
        // check enemies inside player far away? no
        return {samples,state,elapsed,enemies:enemies.length};
      })()`);
      const e = errs(logs);
      push(R4.tests, { id:`R4-GEO-${map.id}`, status:e.total===0?'PASS':'FAIL', type:'assisted-probe', map:map.id, probe, errs:e });
    } catch (err) { push(R4.tests, { id:`R4-GEO-${map.id}`, status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({context,page,logs}); }
  }
  // state cleanup / repeated restarts
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      const runs = [];
      for (let i=0;i<6;i++) {
        const map=INV.maps[i%INV.maps.length].id;
        const char=INV.chars[(i*2)%INV.chars.length].id;
        await startRun(page,{map,diff:'normal',char,mods:[],inv:true});
        await realPlay(page, 3000, {stepMs:300});
        const s = await snap(page).catch(()=>null);
        runs.push({i,map,char,state:s&&s.state,enemies:s&&s.enemies,particles:s&&s.particles,bullets:s&&s.bullets,level:s&&s.level});
        await deep(page, `try{resetGame(); state='cover';}catch(e){};1`).catch(()=>{});
      }
      const e = errs(logs);
      push(R4.tests, { id:'R4-RESTARTS', status:e.total===0?'PASS':'FAIL', type:'gameplay-real+restart', runs, errs:e });
    } catch (err) { push(R4.tests, { id:'R4-RESTARTS', status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({context,page,logs}); }
  }
  R4.endedAt = now(); out.rounds.push(R4); save(out);

  // Round 5: regression of previous fixes + index.html comparison notes
  const R5 = { id:'R5', name:'regresion-comparacion-versiones', startedAt: now(), tests: [] };
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      const chars = await deep(page, `({total:CHARS.length,unlocked:CHARS.filter(c=>meta.chars[c.id]).length,missing:CHARS.filter(c=>!meta.chars[c.id]).map(c=>c.id)})`);
      const cap = await deep(page, `(function(){ startGame(); __deep.capEnemies(650); spawnFinal(); spawnMini(); ringEvent('moth',100); quietRing('moth',100); return enemies.length; })()`);
      const en = await page.evaluate(async()=>{ window.__deep.run("setLang('en');hideOverlays();showCover();1"); await new Promise(r=>setTimeout(r,200)); const bg=getComputedStyle(document.getElementById('coverPlay')).backgroundImage; window.__deep.run("setLang('es');1"); return bg; });
      push(R5.tests,{id:'R5-FIX-CHARS',status:(chars.total===16&&chars.missing.length===0)?'PASS':'FAIL',chars});
      push(R5.tests,{id:'R5-FIX-CAP',status:(cap<=650)?'PASS':'FAIL',cap});
      push(R5.tests,{id:'R5-FIX-COVER',status:en.includes('2-en.png')?'PASS':'FAIL',en});
    } catch(err){ push(R5.tests,{id:'R5-FIX',status:'FAIL',error:String(err&&err.message||err)}); }
    finally { await closeCtx({context,page,logs}); }
  }
  R5.endedAt = now(); out.rounds.push(R5); save(out);

  // summary
  const all = out.rounds.flatMap(r=>r.tests);
  out.summary = { total:all.length, pass:all.filter(t=>t.status==='PASS').length, fail:all.filter(t=>t.status==='FAIL').length, warn:all.filter(t=>t.status==='WARN').length, bugs:out.bugs.length, endedAt:now() };
  save(out);
  fs.writeFileSync(path.resolve(__dirname,'gameplay-phase3-summary.md'), `# Phase 3 Summary\n\n- total: ${out.summary.total}\n- pass: ${out.summary.pass}\n- fail: ${out.summary.fail}\n- warn: ${out.summary.warn}\n- bugs: ${out.summary.bugs}\n`);
  console.log(JSON.stringify(out.summary));
  await browser.close();
}

main().catch(e=>{ console.error(e); process.exit(1); });
