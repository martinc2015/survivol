// Phase 4 Prolonged Real-Time Survival Sessions (10m, 15m, 20m)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { runSession } = require('./survival-bot');

async function runBatch(specs, outFile) {
  const browser = await chromium.launch({ headless: true });
  try {
    const promises = specs.map(async (s) => {
      console.log(`[START] ${s.id}: map=${s.map}, char=${s.char}, diff=${s.diff}, mods=${JSON.stringify(s.mods)}, strategy=${s.strategy}, target=${s.targetRealSec}s`);
      const r = await runSession({ ...s, browser });
      console.log(`[END] ${s.id}: outcome=${r.outcome}, real=${r.realDurationSec}s, game=${Math.round(r.gameElapsedSec)}s, lv=${r.level}, kills=${r.kills}, maxEn=${r.maxEnemies}, avgFps=${r.perfSummary.avgFps}, hp=${r.finalHp}/${r.maxHp}`);
      return r;
    });
    const results = await Promise.all(promises);
    fs.writeFileSync(path.resolve(__dirname, outFile), JSON.stringify({ finishedAt: new Date().toISOString(), results }, null, 2));
    return results;
  } finally {
    await browser.close();
  }
}

async function main() {
  const batch = process.argv[2] || '1';
  if (batch === '1') {
    await runBatch([
      { id: 'p4-10m-bosque-farolera', map: 'bosque', char: 'farolera', diff: 'normal', mods: [], strategy: 'adaptativa', buyShopUpgrades: true, targetRealSec: 605, screenshotIntervalSec: 120, recordVideo: true },
      { id: 'p4-20m-bosque-guardian', map: 'bosque', char: 'guardian', diff: 'normal', mods: ['sinfin'], strategy: 'adaptativa', buyShopUpgrades: true, targetRealSec: 1205, screenshotIntervalSec: 240, recordVideo: true }
    ], 'phase4-prolonged-batch1.json');
  } else if (batch === '2') {
    await runBatch([
      { id: 'p4-15m-bosque-elfa', map: 'bosque', char: 'elfa', diff: 'media', mods: ['sinfin'], strategy: 'equilibrada', buyShopUpgrades: true, targetRealSec: 905, screenshotIntervalSec: 180 },
      { id: 'p4-20m-bosque-farolera', map: 'bosque', char: 'farolera', diff: 'normal', mods: ['sinfin'], strategy: 'adaptativa', buyShopUpgrades: true, targetRealSec: 1205, screenshotIntervalSec: 240, recordVideo: true }
    ], 'phase4-prolonged-batch2.json');
  } else if (batch === '3') {
    await runBatch([
      { id: 'p4-15m-bosque-elfa-v2', map: 'bosque', char: 'elfa', diff: 'media', mods: ['sinfin'], strategy: 'equilibrada', buyShopUpgrades: true, targetRealSec: 905, screenshotIntervalSec: 180 },
      { id: 'p4-15m-frondoso-caballero', map: 'frondoso', char: 'caballero', diff: 'normal', mods: ['sinfin'], strategy: 'adaptativa', buyShopUpgrades: true, targetRealSec: 905, screenshotIntervalSec: 180 }
    ], 'phase4-prolonged-batch3.json');
  }
}

main().catch(e => { console.error(e); process.exit(1); });
