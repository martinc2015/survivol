
  // -------- ITERATION 5: regresión independiente --------
  const it5 = { id:5, name:'regresion-independiente', startedAt: now(), tests: [] };
  {
    const { context, page, logs } = await newCtx(browser);
    try {
      const charCheck = await deep(page, "({total:CHARS.length, missing:CHARS.filter(c=>!meta.chars[c.id]).map(c=>c.id)})");
      const en = await page.evaluate(async()=>{ setLang('en'); hideOverlays(); showCover(); await new Promise(r=>setTimeout(r,200)); const bg=getComputedStyle(document.getElementById('coverPlay')).backgroundImage; const url=bg; setLang('es'); return {bg:url}; });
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
      if (errs.total) recBug(run,{title:'Error JS en regresión mapa',severity:'ALTO',map:map.id,mode:'normal',difficulty:'normal',character:'-',weapon:'-',steps:['jugar real','sim','spawn final'],expected:'sin error',actual:errs.items[0],frequency:'observada',evidence:'it5',cause:'pendiente'});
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
    critical: run.bugs.filter(b=>b.severity==='CRÍTICO').length,
    high: run.bugs.filter(b=>b.severity==='ALTO').length,
    medium: run.bugs.filter(b=>b.severity==='MEDIO').length,
    low: run.bugs.filter(b=>b.severity==='BAJO').length,
    improve: run.bugs.filter(b=>b.severity==='MEJORA').length,
  };
  fs.writeFileSync(path.resolve(__dirname,'gameplay-results.json'), JSON.stringify(run, null, 2));
  const lines = [];
  lines.push('# Gameplay Audit Summary — index-all.html');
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
    lines.push('- Iteración ' + it.id + ' (' + it.name + '): ' + tests.filter(t=>t.status==='PASS').length + '/' + tests.length + ' PASS, ' + tests.filter(t=>t.status==='FAIL').length + ' FAIL');
  }
  lines.push('');
  lines.push('## Bugs');
  if (!run.bugs.length) lines.push('- Ningún bug nuevo confirmado en esta corrida.');
  for (const b of run.bugs) lines.push('- **' + b.id + ' [' + b.severity + ']** ' + b.title + ' — map=' + b.map + ' mode=' + b.mode + ' diff=' + b.difficulty + ' char=' + b.character);
  lines.push('');
  lines.push('## Nota');
  lines.push('Pruebas etiquetadas como gameplay-real usan input de teclado/touch de Playwright. Las etiquetadas assisted-sim/assisted-api usan __deep/__svTest para preparar estado o acelerar tiempo manteniendo update/render activos; no se cuentan como partidas naturales completas.');
  fs.writeFileSync(path.resolve(__dirname,'gameplay-summary.md'), lines.join('\n'));
  console.log(JSON.stringify(run.summary, null, 2));
  await browser.close();
}

main().catch(e=>{ console.error(e); process.exit(1); });
