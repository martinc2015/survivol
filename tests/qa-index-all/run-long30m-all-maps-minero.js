const fs = require('fs');
const path = require('path');
const { runSession } = require('./survival-bot');

const maps = ['bosque','desierto','selva','frondoso','encantado','ciudad','carcel','carretera','puerto','mina'];

(async () => {
  const results = [];
  for (const map of maps) {
    console.log('\n=== LONG 30m RUN:', map, 'minero ===', new Date().toISOString());
    try {
      const r = await runSession({
        id: `long30m-${map}-minero`,
        map,
        char: 'minero',
        diff: 'normal',
        mods: [],
        targetRealSec: 1800,
        tickMs: 90,
        recordVideo: false,
        screenshotIntervalSec: 300,
      });
      results.push({
        map,
        char: 'minero',
        ok: true,
        outcome: r.outcome,
        realDurationSec: r.realDurationSec,
        gameElapsedSec: r.gameElapsedSec,
        level: r.level,
        kills: r.kills,
        finalHp: r.finalHp,
        maxHp: r.maxHp,
        damageTakenEst: r.damageTakenEst,
        deathCause: r.deathCause || null,
        weapons: r.weapons,
        evolutions: r.evolutions,
        passives: r.passives,
        maxEnemies: r.maxEnemies,
        perfSummary: r.perfSummary,
        errors: r.errors,
        error: r.error || null,
      });
    } catch (e) {
      console.error('ERR', map, e && e.stack || e);
      results.push({ map, char: 'minero', ok: false, error: String(e && e.stack || e) });
    }
    await new Promise(r => setTimeout(r, 1000));
  }
  const outPath = path.resolve(__dirname, 'run-long30m-all-maps-minero-results.json');
  fs.writeFileSync(outPath, JSON.stringify({ startedAt: new Date().toISOString(), results }, null, 2));
  console.log('\nWROTE', outPath);
  for (const r of results) {
    console.log('-', r.map, r.outcome || (r.ok ? 'ok' : 'ERR'), 'gameElapsedSec=', r.gameElapsedSec, 'level=', r.level, 'kills=', r.kills);
  }
})().catch(e => { console.error(e); process.exit(1); });
