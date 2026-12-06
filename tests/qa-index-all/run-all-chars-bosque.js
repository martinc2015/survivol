const fs = require('fs');
const path = require('path');
const { runSession } = require('./survival-bot');

const chars = [
  'farolera','rastreador','guardian','elfa','maga','caballero',
  'druida','clerica','nigromante','alquimista','circe','cazador',
  'preso','valentina','capitan','minero'
];

(async () => {
  const results = [];
  for (const ch of chars) {
    console.log('\n=== RUN:', ch, '===');
    try {
      const r = await runSession({
        id: `iter1-bosque-${ch}`,
        map: 'bosque',
        char: ch,
        diff: 'normal',
        mods: [],
        targetRealSec: 90,
        tickMs: 90,
        recordVideo: false,
        screenshotIntervalSec: 45,
      });
      results.push({ char: ch, ok: true, outcome: r.outcome, gameElapsedSec: r.gameElapsedSec, level: r.level, kills: r.kills, finalHp: r.finalHp, maxHp: r.maxHp, errors: r.errors, error: r.error || null, weapons: r.weapons, passives: r.passives });
    } catch (e) {
      console.error('ERR', ch, e && e.stack || e);
      results.push({ char: ch, ok: false, error: String(e && e.stack || e) });
    }
    // small pause
    await new Promise(r => setTimeout(r, 500));
  }
  const outPath = path.resolve(__dirname, 'run-all-chars-bosque-results.json');
  fs.writeFileSync(outPath, JSON.stringify({ startedAt: results[0]?.startedAt || null, finishedAt: new Date().toISOString(), results }, null, 2));
  console.log('\nWROTE', outPath);
  // summary
  const fail = results.filter(x => !x.ok || x.outcome === 'error');
  console.log('SUMMARY: total=', results.length, 'failures/errors=', fail.length);
  for (const f of fail) console.log(' -', f.char, f.outcome || 'EXCEPTION', (f.error||'').slice(0,120));
})().catch(e => { console.error(e); process.exit(1); });
