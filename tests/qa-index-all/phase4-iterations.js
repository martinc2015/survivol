// Phase 4 Iterative Training & Strategy Comparison (Iterations 1-4)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { runSession, EVID_DIR } = require('./survival-bot');

async function main() {
  const browser = await chromium.launch({ headless: true });
  const results = { startedAt: new Date().toISOString(), iterations: [] };
  const save = () => fs.writeFileSync(path.resolve(__dirname, 'phase4-iterations-results.json'), JSON.stringify(results, null, 2));

  try {
    // ITERATION 1: Basic movement & map geometry (bosque, carcel maze, carretera lane, ciudad) - 30s each
    const it1 = { id: 'IT1', name: 'Movimiento basico y geometria de mapas', runs: [] };
    for (const map of ['bosque', 'carcel', 'carretera', 'ciudad']) {
      const r = await runSession({
        id: `it1-${map}`, map, char: 'farolera', diff: 'normal', strategy: 'equilibrada',
        targetRealSec: 30, screenshotIntervalSec: 30, browser
      });
      console.log(`[IT1] ${map}: ${r.outcome} (${r.realDurationSec}s, lv=${r.level}, kills=${r.kills}, stuck=${r.stuckCount}, hp=${r.finalHp}/${r.maxHp})`);
      it1.runs.push(r);
    }
    results.iterations.push(it1);
    save();

    // ITERATION 2: Reactive survival & skill usage on harder maps - 45s each
    const it2 = { id: 'IT2', name: 'Supervivencia reactiva y habilidades', runs: [] };
    for (const [map, diff, char] of [['mina', 'dificil', 'caballero'], ['encantado', 'media', 'circe'], ['puerto', 'normal', 'capitan']]) {
      const r = await runSession({
        id: `it2-${map}`, map, char, diff, strategy: 'adaptativa',
        targetRealSec: 45, screenshotIntervalSec: 45, browser
      });
      console.log(`[IT2] ${map}(${diff},${char}): ${r.outcome} (${r.realDurationSec}s, lv=${r.level}, kills=${r.kills}, skills=${r.skillsUsed}, hp=${r.finalHp}/${r.maxHp})`);
      it2.runs.push(r);
    }
    results.iterations.push(it2);
    save();

    // ITERATION 3: Collection & upgrade intelligence - 90s each
    const it3 = { id: 'IT3', name: 'Recoleccion y seleccion de mejoras', runs: [] };
    for (const [map, char] of [['bosque', 'elfa'], ['selva', 'maga']]) {
      const r = await runSession({
        id: `it3-${map}`, map, char, diff: 'normal', strategy: 'recoleccion',
        targetRealSec: 90, screenshotIntervalSec: 45, browser
      });
      console.log(`[IT3] ${map}(${char}): ${r.outcome} (${r.realDurationSec}s, lv=${r.level}, upgrades=${r.upgradesChosen.length}, kills=${r.kills}, hp=${r.finalHp}/${r.maxHp})`);
      it3.runs.push(r);
    }
    results.iterations.push(it3);
    save();

    // ITERATION 4: Strategy comparison (A-E) - 90s each on desierto media with rastreador
    const it4 = { id: 'IT4', name: 'Comparacion de 5 estrategias', runs: [] };
    for (const strategy of ['evasiva', 'equilibrada', 'recoleccion', 'agresiva', 'adaptativa']) {
      const r = await runSession({
        id: `it4-${strategy}`, map: 'desierto', char: 'rastreador', diff: 'media', strategy,
        targetRealSec: 90, screenshotIntervalSec: 45, browser
      });
      console.log(`[IT4] ${strategy}: ${r.outcome} (${r.realDurationSec}s, lv=${r.level}, kills=${r.kills}, dmgTaken=${Math.round(r.damageTakenEst)}, hp=${r.finalHp}/${r.maxHp})`);
      it4.runs.push(r);
    }
    results.iterations.push(it4);
    results.endedAt = new Date().toISOString();
    save();
  } finally {
    await browser.close();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
