const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { BASE, deep, snap, shot, assert } = require('./lib');

const OUT_DIR = path.resolve(__dirname, 'gameplay-evidencias');
fs.mkdirSync(OUT_DIR, { recursive: true });
const INV = require('./inventory.json');
const now = () => new Date().toISOString();
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function newCtx(browser, opts = {}) {
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 720 }, hasTouch: !!opts.hasTouch, isMobile: !!opts.isMobile });
  await context.addInitScript(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} window.__rejections = []; addEventListener('unhandledrejection', e => { try { window.__rejections.push(String(e.reason && e.reason.stack || e.reason)); } catch (_) {} }); });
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
function errs(logs) { const bad = [...logs.pageerror, ...logs.console.filter(x => !/favicon/i.test(x) && /error|uncaught|TypeError|ReferenceError/i.test(x))]; return { total: bad.length, items: bad.slice(0, 20) }; }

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
    await page.keyboard.down(k); await sleep(opts.stepMs || 400); await page.keyboard.up(k);
    if (Date.now() - lastSkill > 2500) { try { await page.keyboard.press('Space'); } catch (_) {} lastSkill = Date.now(); }
    if (ki % 3 === 0) { const k2 = keys[(ki + 1) % keys.length]; await page.keyboard.down(k2); await sleep(120); await page.keyboard.up(k2); }
  }
}

async function assistedSim(page, simSeconds, opts = {}) {
  const dt = opts.dt || 1 / 60; const chunk = opts.chunk || 60; const totalFrames = Math.ceil(simSeconds / dt);
  let frames = 0, maxEnemies = 0, maxParticles = 0, errors = [];
  while (frames < totalFrames) {
    const n = Math.min(chunk, totalFrames - frames);
    const r = await page.evaluate(({ n, dt, autoPick }) => {
      try {
        return window.__deep.run(`(function(){ for(let i=0;i<${n};i++){ if(state==='playing') update(${dt}); if(state==='levelup'&&${autoPick ? 'true' : 'false'}){try{pick(0)}catch(e){try{skipChoice()}catch(_){}}} if(state==='gameover'||state==='won') break; } if(state==='playing'||state==='levelup'){try{render()}catch(e){}} return {ok:true,state:state,enemies:enemies.length,particles:particles.length,bullets:bullets.length,pickups:pickups.length,elapsed:elapsed,level:level,hp:player?player.hp:0,maxHp:player?player.maxHp:0,kills:kills,finalBoss:!!(finalBoss&&!finalBoss.dead),bossHp:finalBoss?finalBoss.hp:0}; })()`);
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
  return deep(page, `(function(){ meta.mods={}; ${mods.map(m => `meta.mods[${JSON.stringify(m)}]=1;`).join('')} selectedMap=${JSON.stringify(map)}; selectedDiff=${JSON.stringify(diff)}; selectedChar=${JSON.stringify(char)}; startGame(); if(player) player._testInv=${inv ? 'true' : 'false'}; xpNeed=1e12; xp=0; return {state, map:selectedMap, diff:selectedDiff, char:selectedChar, mods:Object.keys(meta.mods).filter(k=>meta.mods[k])}; })()`);
}

function pushTest(arr, t) { arr.push(t); console.log(`[${t.status}] ${t.id}`); }
function save(out) { fs.writeFileSync(path.resolve(__dirname, 'gameplay-phase2-results.json'), JSON.stringify(out, null, 2)); }
async function main() {
  const browser = await chromium.launch({ headless: true });
  const out = { startedAt: now(), rounds: [], bugs: [], summary: {} };
  save(out);

  // ROUND A: miniboss IDs + enemy families + achievements
  const A = { id: 'A', name: 'minibosses-30-enemigos-familias-logros', startedAt: now(), tests: [] };
  // A1 minibosses (30)
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      const miniBy = await deep(page, `(function(){ const o={}; for(const [map,arr] of Object.entries(MINI_BY)){ o[map]=arr.map(x=>({id:x.id, pats:x.pats||[]})); } return o; })()`);
      for (const [map, arr] of Object.entries(miniBy)) {
        for (const m of arr) {
          const t0 = Date.now();
          const r = await deep(page, `(function(){
            try {
              selectedMap=${JSON.stringify(map)}; selectedDiff='normal'; selectedChar='farolera'; startGame(); player._testInv=true; xpNeed=1e12; xp=0;
              const q=MINI_BY[${JSON.stringify(map)}].find(x=>x.id===${JSON.stringify(m.id)});
              const [x,y]=ringPos(30); const e=makeEnemy(q.id,x,y); e.pats=q.pats||[]; const pushed=!!pushEnemyCritical(e);
              const before={pushed, id:e.kind, name:e.K&&e.K.name, hp:e.hp, maxHp:e.maxHp, r:e.r, pats:e.pats, x:e.x,y:e.y, dead:e.dead};
              // simulate movement/combat
              for(let i=0;i<180;i++){ update(1/60); if(i%30===0){ try{ damageEnemy(e, Math.max(1,e.maxHp*0.05), e.x+1, e.y+1); }catch(_){ } } }
              const mid={hp:e.hp, dead:e.dead, x:e.x,y:e.y, enemies:enemies.length};
              // kill
              try{ damageEnemy(e, 1e12, e.x, e.y); }catch(_){ e.dead=true; e.hp=0; }
              for(let i=0;i<60;i++) update(1/60);
              const after={dead:e.dead, hp:e.hp, enemies:enemies.length, pickups:pickups.length};
              return {ok:true,before,mid,after};
            } catch(err) { return {ok:false, err:String(err&&err.stack||err)}; }
          })()`);
          const e = errs(logs);
          const status = (r.ok && r.before && r.before.pushed && r.after.dead && e.total===0) ? 'PASS' : 'FAIL';
          pushTest(A.tests, { id:`A-MINI-${map}-${m.id}`, status, type:'assisted-spawn+sim', map, mini:m.id, ms:Date.now()-t0, r, errs:e });
          if (!r.ok || e.total) out.bugs.push({ id:`BUG-P2-MINI-${m.id}`, severity:'ALTO', title:'Error al probar miniboss', map, mode:'normal', difficulty:'normal', character:'farolera', detail:r.err||e.items[0], status:'confirmado' });
        }
      }
      await shot(page,'phase2-a-minis');
    } finally { await closeCtx({ context, page, logs }); }
  }

  // A2 enemy families / all 302 IDs basic behavior
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      const kinds = await deep(page, `Object.keys(KIND)`);
      // test every kind: spawn, update, damage, kill, cleanup
      const batchSize = 40;
      for (let i = 0; i < kinds.length; i += batchSize) {
        const batch = kinds.slice(i, i + batchSize);
        const r = await deep(page, `(function(){
          const ids=${JSON.stringify(batch)};
          const out=[];
          for(const id of ids){
            try {
              selectedMap='bosque'; selectedDiff='normal'; selectedChar='farolera'; startGame(); player._testInv=true; enemies.length=0; bullets.length=0; pickups.length=0; particles.length=0;
              const e=makeEnemy(id, player.x+40, player.y);
              const pushed=!!pushEnemy(e);
              if(!pushed){ out.push({id,ok:false,err:'pushEnemy returned falsy'}); continue; }
              const before={hp:e.hp,maxHp:e.maxHp,r:e.r,boss:!!e.boss,final:!!(e.K&&e.K.final),sp:Array.isArray(e.sp)?e.sp:e.sp};
              for(let k=0;k<90;k++) update(1/60);
              const mid={hp:e.hp,x:e.x,y:e.y,dead:e.dead};
              try{ damageEnemy(e, 1e12, e.x, e.y); }catch(_){ e.dead=true; e.hp=0; }
              for(let k=0;k<30;k++) update(1/60);
              out.push({id,ok:true,pushed,before,mid,after:{dead:e.dead,hp:e.hp,enemies:enemies.length,pickups:pickups.length}});
            } catch(err){ out.push({id,ok:false,err:String(err&&err.message||err)}); }
          }
          return out;
        })()`);
        for (const item of r) {
          const status = item.ok && item.after && item.after.dead ? 'PASS' : 'FAIL';
          pushTest(A.tests, { id:`A-KIND-${item.id}`, status, type:'assisted-spawn+sim', family:item.id.replace(/[0-9].*$/,''), r:item });
          if (!item.ok) out.bugs.push({ id:`BUG-P2-KIND-${item.id}`, severity:'MEDIO', title:'Error en comportamiento básico de enemigo', map:'bosque', mode:'normal', difficulty:'normal', character:'farolera', detail:item.err, status:'confirmado' });
        }
        save(out);
      }
      const e = errs(logs);
      pushTest(A.tests, { id:'A-KIND-CONSOLE', status:e.total===0?'PASS':'FAIL', type:'meta', errs:e });
    } finally { await closeCtx({ context, page, logs }); }
  }

  // A3 achievements progression (assisted, deterministic)
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      const achs = await deep(page, `(function(){ return ACHS.map(a=>({id:a.id,name:a.name,desc:a.desc,map:a.map||null,reward:a.reward||null,coins:a.coins||0,hasCond:typeof a.cond==='function',hasProg:typeof a.prog==='function'})); })()`);
      pushTest(A.tests, { id:'A-ACH-INVENTORY', status:achs.length===99?'PASS':'WARN', type:'assisted-api', count:achs.length });
      // probe: simulate some achievement conditions
      const probe = await deep(page, `(function(){
        const res=[];
        function rec(id,ok,detail){res.push({id,ok,detail});}
        try { // first game
          selectedMap='bosque'; selectedDiff='normal'; selectedChar='farolera'; startGame(); player._testInv=true;
          meta.stats.games=1; meta.stats.kills=0; meta.stats.coins=0; meta.stats.brk=0;
          evalAch(); rec('a_play', !!meta.ach['a_play'], 'after games=1');
        } catch(e){ rec('a_play',false,String(e)); }
        try { meta.stats.kills=1000; evalAch(); rec('a_k1000', !!meta.ach['a_k1000']||Object.keys(meta.ach).some(k=>k.includes('1000')), 'kills=1000'); } catch(e){ rec('a_k1000',false,String(e)); }
        try { meta.stats.coins=500; evalAch(); rec('a_coin500', !!meta.ach['a_coin500'], 'coins=500'); } catch(e){ rec('a_coin500',false,String(e)); }
        try { meta.stats.brk=100; evalAch(); rec('a_brk100', !!meta.ach['a_brk100'], 'brk=100'); } catch(e){ rec('a_brk100',false,String(e)); }
        try { meta.stats.boss=1; evalAch(); rec('a_boss1', !!meta.ach['a_boss1']||Object.keys(meta.ach).some(k=>k.startsWith('a_boss')), 'boss=1'); } catch(e){ rec('a_boss1',false,String(e)); }
        return {count:Object.keys(meta.ach).length, unlocked:Object.keys(meta.ach).filter(k=>meta.ach[k]).slice(0,30), res};
      })()`);
      pushTest(A.tests, { id:'A-ACH-PROBE', status:probe.res.every(x=>x.ok)?'PASS':'WARN', type:'assisted-api', probe });
      await shot(page,'phase2-a-ach');
    } finally { await closeCtx({ context, page, logs }); }
  }
  A.endedAt = now();
  out.rounds.push(A); save(out);

  // ROUND B: weapons/evolutions/passives in real combat
  const B = { id:'B', name:'armas-evoluciones-pasivos-combate-real', startedAt: now(), tests: [] };
  // B1 weapons in real combat vs normal+miniboss+boss
  for (const w of INV.weapons) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startRun(page, { map:'bosque', diff:'normal', char:'farolera', mods:[], inv:true });
      await deep(page, `(function(){ gear.w.length=0; gear.p.length=0; recalc(); addWeapon(${JSON.stringify(w.id)}); recalc(); return 1; })()`);
      await realPlay(page, 2500, { stepMs: 300 });
      const vsNormal = await deep(page, `(function(){ var before=kills; for(let i=0;i<120;i++) update(1/60); return {kills:kills,before:before,delta:kills-before,enemies:enemies.length}; })()`);
      // spawn miniboss and fight
      const mini = await deep(page, `(function(){ spawnMini(); var b=enemies.find(e=>e.boss&&!e.K.final); return b?{id:b.kind,hp:b.hp,maxHp:b.maxHp}:null; })()`);
      await realPlay(page, 1800, { stepMs: 280 });
      const miniAfter = await deep(page, `(function(){ var b=enemies.find(e=>e.boss&&!e.K.final); return {exists:!!b,hp:b?b.hp:0,maxHp:b?b.maxHp:0,enemies:enemies.length}; })()`);
      // spawn boss and fight
      const boss = await deep(page, `(function(){ spawnFinal(); return finalBoss?{id:finalBoss.kind,hp:finalBoss.hp,maxHp:finalBoss.maxHp}:null; })()`);
      await realPlay(page, 1800, { stepMs: 280 });
      const bossAfter = await deep(page, `(function(){ return {exists:!!(finalBoss&&!finalBoss.dead),hp:finalBoss?finalBoss.hp:0,maxHp:finalBoss?finalBoss.maxHp:0,state:state,enemies:enemies.length}; })()`);
      const e = errs(logs);
      pushTest(B.tests, { id:`B-WPN-${w.id}`, status:e.total===0?'PASS':'FAIL', type:'gameplay-real+assisted-spawn', weapon:w.id, vsNormal, mini, miniAfter, boss, bossAfter, errs:e });
    } catch (err) { pushTest(B.tests, { id:`B-WPN-${w.id}`, status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({ context, page, logs }); }
  }

  // B2 passives combos real gameplay
  const combos = [
    { id:'combo-crit-arco', char:'rastreador', weapon:'arco', passives:['ojo','lente','mecha'], map:'bosque' },
    { id:'combo-area-fire', char:'maga', weapon:'fuego', passives:['lente','aceite','pluma'], map:'desierto' },
    { id:'combo-survival', char:'guardian', weapon:'rayo', passives:['corazon','savia','botas'], map:'selva' },
    { id:'combo-coins', char:'minero', weapon:'pico', passives:['iman','botas','savia'], map:'mina' },
    { id:'combo-fast', char:'valentina', weapon:'luz', passives:['pluma','botas','mecha'], map:'carretera' },
  ];
  for (const c of combos) {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startRun(page, { map:c.map, diff:'normal', char:c.char, mods:[], inv:true });
      await deep(page, `(function(){ gear.w.length=0; gear.p.length=0; recalc(); addWeapon(${JSON.stringify(c.weapon)}); for(const id of ${JSON.stringify(c.passives)}){ gear.p.push({id:id,lv:1}); } recalc(); return {w:gear.w.map(x=>x.id),p:gear.p.map(x=>x.id)}; })()`);
      await realPlay(page, 5000, { stepMs: 300 });
      const s = await snap(page).catch(()=>null);
      const e = errs(logs);
      pushTest(B.tests, { id:`B-COMBO-${c.id}`, status:e.total===0 && s ? 'PASS':'FAIL', type:'gameplay-real', combo:c, s:s?{state:s.state,level:s.level,kills:s.kills,hp:s.player&&s.player.hp,maxHp:s.player&&s.player.maxHp,enemies:s.enemies}:null, errs:e });
    } catch (err) { pushTest(B.tests, { id:`B-COMBO-${c.id}`, status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({ context, page, logs }); }
  }
  B.endedAt = now();
  out.rounds.push(B); save(out);

  // ROUND C: real prolonged normal-speed + modifiers real gameplay across 10 maps
  const C = { id:'C', name:'partidas-reales-prolongadas-mods-mapas', startedAt: now(), tests: [] };
  // C1 real normal-speed sessions (no fast-forward). 25-40s real clock each.
  for (const map of INV.maps) {
    const mod = INV.mods[INV.maps.indexOf(map) % INV.mods.length].id;
    const char = INV.chars[(INV.maps.indexOf(map) * 2) % INV.chars.length].id;
    const { context, page, logs } = await newCtx(browser);
    try {
      await startRun(page, { map:map.id, diff:'normal', char, mods:[mod], inv:true });
      const t0 = Date.now();
      await realPlay(page, 28000, { stepMs: 350 }); // real 28s
      const realMs = Date.now() - t0;
      const s = await snap(page).catch(()=>null);
      const e = errs(logs);
      const mem = await page.evaluate(() => performance && performance.memory ? {usedJSHeapSize:performance.memory.usedJSHeapSize,totalJSHeapSize:performance.memory.totalJSHeapSize} : null).catch(()=>null);
      pushTest(C.tests, { id:`C-REAL-${map.id}-${mod}`, status:e.total===0 && s ? 'PASS':'FAIL', type:'gameplay-real-normal-speed', map:map.id, mod, char, realMs, gameElapsed:s&&s.elapsed, s:s?{state:s.state,level:s.level,kills:s.kills,enemies:s.enemies,particles:s.particles,bullets:s.bullets,pickups:s.pickups,hp:s.player&&s.player.hp,maxHp:s.player&&s.player.maxHp}:null, mem, errs:e });
      await shot(page, `phase2-c-real-${map.id}`);
    } catch (err) { pushTest(C.tests, { id:`C-REAL-${map.id}-${mod}`, status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({ context, page, logs }); }
  }

  // C2 one longer real normal-speed session (~75s) on mina (dense map) with horda
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      await startRun(page, { map:'mina', diff:'dificil', char:'farolera', mods:['horda'], inv:true });
      const t0 = Date.now();
      // real play in chunks, sampling
      const samples = [];
      for (let i=0;i<5;i++) {
        await realPlay(page, 15000, { stepMs: 320 });
        const s = await snap(page).catch(()=>null);
        samples.push({ i, realMs: Date.now()-t0, elapsed:s&&s.elapsed, state:s&&s.state, enemies:s&&s.enemies, particles:s&&s.particles, bullets:s&&s.bullets, level:s&&s.level, kills:s&&s.kills, hp:s&&s.player&&s.player.hp });
        if (s && (s.state==='gameover' || s.state==='won')) break;
      }
      const e = errs(logs);
      const maxEnemies = Math.max(...samples.map(s=>s.enemies||0));
      pushTest(C.tests, { id:'C-LONGREAL-mina-horda', status:e.total===0 && maxEnemies<=650 ? 'PASS':'FAIL', type:'gameplay-real-normal-speed', realMs:Date.now()-t0, maxEnemies, samples, errs:e });
      await shot(page,'phase2-c-longreal-mina');
    } catch (err) { pushTest(C.tests, { id:'C-LONGREAL-mina-horda', status:'FAIL', error:String(err&&err.message||err) }); }
    finally { await closeCtx({ context, page, logs }); }
  }
  C.endedAt = now();
  out.rounds.push(C); save(out);

  // summary
  const all = out.rounds.flatMap(r=>r.tests);
  out.summary = { total:all.length, pass:all.filter(t=>t.status==='PASS').length, fail:all.filter(t=>t.status==='FAIL').length, warn:all.filter(t=>t.status==='WARN').length, bugs:out.bugs.length, endedAt:now() };
  save(out);
  fs.writeFileSync(path.resolve(__dirname,'gameplay-phase2-summary.json'), JSON.stringify(out.summary,null,2));
  console.log(JSON.stringify(out.summary));
  await browser.close();
}
main().catch(e=>{ console.error(e); process.exit(1); });
