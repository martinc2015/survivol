const fs = require('fs');
const path = require('path');

const qaDir = __dirname;
const evidDir = path.join(qaDir, 'gameplay-evidencias', 'phase4');

const itData = JSON.parse(fs.readFileSync(path.join(qaDir, 'phase4-iterations-results.json'), 'utf8'));
const b1 = JSON.parse(fs.readFileSync(path.join(qaDir, 'phase4-prolonged-batch1.json'), 'utf8'));
const b2 = JSON.parse(fs.readFileSync(path.join(qaDir, 'phase4-prolonged-batch2.json'), 'utf8'));
const b3 = JSON.parse(fs.readFileSync(path.join(qaDir, 'phase4-prolonged-batch3.json'), 'utf8'));
const it5Test = JSON.parse(fs.readFileSync(path.join(evidDir, 'it5-test-bosque-log.json'), 'utf8')).result;

const allProlonged = [...b1.results, ...b2.results, ...b3.results];
const validProlonged = allProlonged.filter(r => r.id !== 'p4-15m-bosque-elfa'); // exclude stalled merchant bug run from survival stats, keep documented separately

const itRuns = [];
for (const it of itData.iterations) {
  for (const r of it.runs) itRuns.push({ iteration: it.id, ...r });
}

const allRuns = [...itRuns, it5Test, ...allProlonged];

function statsFor(runs) {
  const durs = runs.map(r => r.realDurationSec).sort((a, b) => a - b);
  const n = durs.length;
  const sum = durs.reduce((a, b) => a + b, 0);
  const med = n ? (n % 2 ? durs[(n - 1) / 2] : (durs[n / 2 - 1] + durs[n / 2]) / 2) : 0;
  return {
    count: n,
    bestSec: n ? durs[n - 1] : 0,
    avgSec: n ? Math.round((sum / n) * 100) / 100 : 0,
    medianSec: Math.round(med * 100) / 100,
    pct5m: n ? Math.round((durs.filter(x => x >= 300).length / n) * 1000) / 10 : 0,
    pct10m: n ? Math.round((durs.filter(x => x >= 600).length / n) * 1000) / 10 : 0,
    pct15m: n ? Math.round((durs.filter(x => x >= 900).length / n) * 1000) / 10 : 0,
    pct20m: n ? Math.round((durs.filter(x => x >= 1200).length / n) * 1000) / 10 : 0
  };
}

const out = {
  phase: 4,
  generatedAt: new Date().toISOString(),
  objectives: {
    target10m: { required: 3, achieved: validProlonged.filter(r => r.realDurationSec >= 600).length, met: validProlonged.filter(r => r.realDurationSec >= 600).length >= 3 },
    target15m: { required: 2, achieved: validProlonged.filter(r => r.realDurationSec >= 900).length, met: validProlonged.filter(r => r.realDurationSec >= 900).length >= 2 },
    target20m: { required: 1, achieved: validProlonged.filter(r => r.realDurationSec >= 1200).length, met: validProlonged.filter(r => r.realDurationSec >= 1200).length >= 1 }
  },
  overallStatsAllRuns: statsFor(allRuns.filter(r => r.id !== 'p4-15m-bosque-elfa')),
  prolongedStatsValid: statsFor(validProlonged),
  iterations: itData.iterations,
  it5Validation: it5Test,
  prolongedRuns: allProlonged,
  botBugsFoundAndFixed: [
    { id: 'BOT-1', desc: 'page.keyboard.press(" ") era demasiado rápido (~1ms) y skillTick(dt) en rAF no alcanzaba a leer keys[" "]=true.', fix: 'Mantener barra espaciadora 45ms + medir activación real por salto de skillCd.' },
    { id: 'BOT-2', desc: 'Bot huía en línea recta dejando atrás sus gemas de XP, quedando en nivel 1 y muriendo a los ~120s.', fix: 'Circle-kiting tangencial + mayor atracción de gemas + evasión extrema de bosses.' },
    { id: 'BOT-3', desc: 'En p4-15m-bosque-elfa, al abrirse el Mercader (choice.shop) con monedas insuficientes, el bot reintentaba comprar en bucle y el reloj de juego quedó en 170s.', fix: 'Detectar choice.shop o levelup persistente >2 ticks y salir con #skipBtn / tecla x.' }
  ],
  gameBugsConfirmed: []
};

fs.writeFileSync(path.join(qaDir, 'gameplay-phase4-results.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ objectives: out.objectives, overallStatsAllRuns: out.overallStatsAllRuns, prolongedStatsValid: out.prolongedStatsValid }, null, 2));
