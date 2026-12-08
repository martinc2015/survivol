// Main Playwright survival bot runner for Survivol Phase 4.
// Uses real Playwright keyboard/click inputs; reads game state via window.__deep (read-only).

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { perceive } = require('./bot/perception');
const { BotController } = require('./bot/decision');
const { chooseUpgrade } = require('./bot/upgrade-policy');

const BASE = process.env.QA_BASE || 'http://127.0.0.1:4180';
const DEFAULT_EVID_DIR = path.resolve(__dirname, 'gameplay-evidencias', 'phase4');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function runSession(opts = {}) {
  const {
    id = `run-${Date.now()}`,
    map = 'bosque',
    char = 'farolera',
    diff = 'normal',
    mods = [],
    strategy = 'adaptativa',
    targetRealSec = 60,
    tickMs = 90,
    buyShopUpgrades = false,
    shopMaxBuys = Infinity,
    recordVideo = false,
    traceOnFail = true,
    screenshotIntervalSec = 60,
    browser: externalBrowser = null,
    evidDir = DEFAULT_EVID_DIR,
    seedMaxMeta = false
  } = opts;
  const EVID_DIR = evidDir;
  fs.mkdirSync(EVID_DIR, { recursive: true });

  const ownBrowser = !externalBrowser;
  const browser = externalBrowser || await chromium.launch({ headless: true });

  const ctxOpts = { viewport: { width: 1280, height: 720 } };
  if (recordVideo) {
    const vidDir = path.join(EVID_DIR, 'videos', id);
    fs.mkdirSync(vidDir, { recursive: true });
    ctxOpts.recordVideo = { dir: vidDir, size: { width: 1280, height: 720 } };
  }

  const context = await browser.newContext(ctxOpts);
  await context.addInitScript((cfg) => {
    try {
      localStorage.clear(); sessionStorage.clear();
      if (cfg && cfg.seedMaxMeta) {
        const ups = {vida:5,savia:3,armadura:5,resist:4,escudo:2,jugosas:3,sedbayas:4,revive:1,poder:5,ritmo:5,crit:5,letal:5,area:5,pspd:5,paso:5,iman:3,sabio:5,semilla:3,skip:3,mano:3,avaricia:5,fortuna:5,magnet:3,suerte:5,xp:5,oro:5};
        const meta = {bank:999999,ups,wins:{},best:{},found:{},ach:{},ms:{},bd:{},bk:{},seen:{},mods:{},boss:{},codex:{}};
        localStorage.setItem('sombras-meta-TEST', JSON.stringify(meta));
      }
    } catch (e) {}
    window.__rejections = [];
    window.__errlog = [];
    addEventListener('unhandledrejection', e => { try { window.__rejections.push(String(e.reason && e.reason.stack || e.reason)); } catch (_) {} });
    window.addEventListener('error', e => { try { window.__errlog.push(String(e.message || e)); } catch (_) {} });
  }, { seedMaxMeta: !!opts.seedMaxMeta });

  if (traceOnFail) {
    await context.tracing.start({ screenshots: true, snapshots: true }).catch(() => {});
  }

  const page = await context.newPage();
  const logs = { consoleErrors: [], pageErrors: [], requestFailed: [] };
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'assert') logs.consoleErrors.push(m.text()); });
  page.on('pageerror', e => logs.pageErrors.push(String(e && e.stack || e)));
  page.on('requestfailed', r => { if (!/favicon/i.test(r.url())) logs.requestFailed.push(`${r.url()} :: ${r.failure() && r.failure().errorText}`); });

  const ctrl = new BotController(strategy);
  const heldKeys = new Set();
  const decisionsLog = [];
  const upgradesChosen = [];
  const perfSamples = [];
  const screenshots = [];

  const statusPath = path.join(EVID_DIR, `${id}-status.json`);
  const writeStatus = (extra = {}) => {
    try {
      const stNow = extra.st || null;
      const payload = {
        id, map, char, diff, mods,
        phase: extra.phase || 'running',
        startedAt: result.startedAt,
        updatedAt: new Date().toISOString(),
        targetRealSec,
        realElapsedSec: Math.round(((Date.now() - tStartSafe) / 1000) * 10) / 10,
        gameElapsedSec: stNow && typeof stNow.elapsed === 'number' ? Math.round(stNow.elapsed * 10) / 10 : result.gameElapsedSec,
        outcome: result.outcome,
        level: stNow ? stNow.level : result.level,
        kills: stNow ? stNow.kills : result.kills,
        hp: stNow && stNow.player ? Math.round(stNow.player.hp * 10) / 10 : result.finalHp,
        maxHp: stNow && stNow.player ? stNow.player.maxHp : result.maxHp,
        enemies: stNow && stNow.counts ? stNow.counts.enemies : null,
        state: stNow ? stNow.state : null,
      };
      fs.writeFileSync(statusPath, JSON.stringify(payload, null, 2));
    } catch (e) {}
  };

  let result = {
    id, map, char, diff, mods, strategy, buyShopUpgrades,
    targetRealSec,
    startedAt: new Date().toISOString(),
    endedAt: null,
    realDurationSec: 0,
    gameElapsedSec: 0,
    outcome: 'unknown', // 'survived-target', 'gameover', 'won', 'error'
    deathCause: null,
    level: 1,
    kills: 0,
    coins: 0,
    initialHp: 0,
    finalHp: 0,
    maxHp: 0,
    damageTakenEst: 0,
    maxEnemies: 0,
    maxBullets: 0,
    maxParticles: 0,
    weapons: [],
    evolutions: [],
    passives: [],
    upgradesChosen,
    skillsUsed: 0,
    stuckCount: 0,
    dirChanges: 0,
    perfSummary: {},
    errors: logs,
    screenshots
  };
  const tStartSafe = Date.now();
  writeStatus({ phase: 'starting' });

  async function releaseAllKeys() {
    for (const k of Array.from(heldKeys)) {
      await page.keyboard.up(k).catch(() => {});
      heldKeys.delete(k);
    }
  }

  async function applyKeys(desired) {
    const want = new Set(desired);
    for (const k of Array.from(heldKeys)) {
      if (!want.has(k)) {
        await page.keyboard.up(k).catch(() => {});
        heldKeys.delete(k);
      }
    }
    for (const k of want) {
      if (!heldKeys.has(k)) {
        await page.keyboard.down(k).catch(() => {});
        heldKeys.add(k);
      }
    }
  }

  try {
    await page.goto(`${BASE}/index-all.html?test=1&deep=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__svTest && window.__deep, null, { timeout: 20000 });
    await sleep(250);

    if (buyShopUpgrades) {
      await page.click('#coverShopBtn');
      await page.waitForSelector('#shopOverlay:not(.hidden)', { timeout: 5000 });
      // Buy available upgrades via real UI clicks (limited by shopMaxBuys; Infinity = buy all available)
      let buys = 0;
      for (let step = 0; step < 60; step++) {
        if (buys >= shopMaxBuys) break;
        const hasCan = await page.locator('#shopCards .tile.can').count();
        if (!hasCan) break;
        await page.locator('#shopCards .tile.can').first().click();
        await sleep(30);
        let didBuy = false;
        while (await page.locator('#buyBtn:not(:disabled)').count()) {
          await page.click('#buyBtn');
          await sleep(25);
          didBuy = true;
        }
        if (didBuy) buys++;
      }
      await page.click('#shopBackBtn');
      await sleep(150);
    }

    // Start run cleanly without cheats (normal vulnerability, normal XP, normal clock)
    await page.evaluate(({ map, diff, char, mods }) => {
      window.__deep.run(`(function(){
        meta.mods = {};
        ${mods.map(m => `meta.mods[${JSON.stringify(m)}] = 1;`).join('')}
        selectedMap = ${JSON.stringify(map)};
        selectedDiff = ${JSON.stringify(diff)};
        selectedChar = ${JSON.stringify(char)};
        startGame();
      })()`);
    }, { map, diff, char, mods });

    await sleep(150);
    let snap0 = await perceive(page);
    result.initialHp = snap0.player ? snap0.player.hp : 0;
    result.maxHp = snap0.player ? snap0.player.maxHp : 0;

    // Initial screenshot
    const initShot = path.join(EVID_DIR, `${id}-start.png`);
    await page.screenshot({ path: initShot }).catch(() => {});
    screenshots.push(path.relative(path.resolve(__dirname, '..', '..'), initShot).replace(/\\/g, '/'));

    const tStart = Date.now();
    const tEnd = tStart + targetRealSec * 1000;
    let lastShotT = tStart;
    let lastLogT = tStart;
    let lastPerfT = tStart;
    let lastSkillPressT = 0;
    let prevSkillCd = snap0.skill ? snap0.skill.cd : 6;
    let realSkillsUsed = 0;
    let prevHp = result.initialHp;
    let dangerShotTaken = false;
    let lvlShotTaken = false;
    let levelupStuckCount = 0;

    while (Date.now() < tEnd) {
      const now = Date.now();
      const st = await perceive(page);
      if (st.state !== 'levelup') levelupStuckCount = 0;

      if (st.skill) {
        if (prevSkillCd <= 0.1 && st.skill.cd > 0.5) realSkillsUsed++;
        prevSkillCd = st.skill.cd;
      }

      if (st.player) {
        if (st.player.hp < prevHp) {
          result.damageTakenEst += (prevHp - st.player.hp);
        }
        prevHp = st.player.hp;
        result.finalHp = st.player.hp;
        result.maxHp = st.player.maxHp;
      }

      result.gameElapsedSec = st.elapsed;
      result.level = st.level;
      result.kills = st.kills;
      result.coins = st.coins;
      if (st.counts.enemies > result.maxEnemies) result.maxEnemies = st.counts.enemies;
      if (st.counts.bullets > result.maxBullets) result.maxBullets = st.counts.bullets;
      if (st.counts.particles > result.maxParticles) result.maxParticles = st.counts.particles;
      result.weapons = st.gear.w;
      result.evolutions = st.gear.w.filter(w => w.evo).map(w => w.id);
      result.passives = st.gear.p;

      // Check end states
      if (st.state === 'gameover' || st.state === 'won' || (st.player && st.player.dead)) {
        result.outcome = st.state === 'won' ? 'won' : 'gameover';
        if (result.outcome === 'gameover') {
          const nearNames = st.enemies.slice(0, 5).map(e => `${e.kind}(d=${Math.round(e.d)},dmg=${Math.round(e.dmg)})`);
          result.deathCause = {
            elapsed: st.elapsed,
            level: st.level,
            enemiesTotal: st.counts.enemies,
            nearestEnemies: nearNames,
            playerPos: st.player ? { x: Math.round(st.player.x), y: Math.round(st.player.y) } : null,
            lastDecision: decisionsLog.length ? decisionsLog[decisionsLog.length - 1] : null
          };
        }
        const endShot = path.join(EVID_DIR, `${id}-${result.outcome}.png`);
        await page.screenshot({ path: endShot }).catch(() => {});
        screenshots.push(path.relative(path.resolve(__dirname, '..', '..'), endShot).replace(/\\/g, '/'));
        writeStatus({ phase: 'done', st });
        break;
      }

      // Handle level up / chest / relic / merchant UI via real clicks/keys
      if (st.state === 'levelup') {
        await releaseAllKeys();
        levelupStuckCount++;
        if (!lvlShotTaken) {
          lvlShotTaken = true;
          const sPath = path.join(EVID_DIR, `${id}-levelup.png`);
          await page.screenshot({ path: sPath }).catch(() => {});
          screenshots.push(path.relative(path.resolve(__dirname, '..', '..'), sPath).replace(/\\/g, '/'));
        }
        // Wait for lvlLock (280ms)
        await sleep(310);
        // If this is the in-game Merchant (shop) and we either can't afford or already tried, leave via #skipBtn
        if ((st.choice && st.choice.shop) || levelupStuckCount > 2) {
          try {
            await page.click('#skipBtn', { timeout: 800 });
          } catch (e) {
            await page.keyboard.press('x').catch(() => {});
          }
          await sleep(150);
          continue;
        }
        const pickRes = chooseUpgrade(st, strategy);
        upgradesChosen.push({ t: Math.round(st.elapsed), level: st.level, ...pickRes });
        try {
          await page.click(`#lvlCards .card:nth-child(${pickRes.idx + 1})`, { timeout: 800 });
        } catch (e) {
          await page.keyboard.press(String(pickRes.idx + 1)).catch(() => {});
        }
        await sleep(120);
        continue;
      }

      // Danger screenshot (low HP with enemies nearby)
      if (!dangerShotTaken && st.player && st.player.maxHp > 0 && st.player.hp / st.player.maxHp < 0.35 && st.enemies.length >= 5) {
        dangerShotTaken = true;
        const dPath = path.join(EVID_DIR, `${id}-danger.png`);
        await page.screenshot({ path: dPath }).catch(() => {});
        screenshots.push(path.relative(path.resolve(__dirname, '..', '..'), dPath).replace(/\\/g, '/'));
      }

      // Periodic screenshot
      if (screenshotIntervalSec > 0 && now - lastShotT >= screenshotIntervalSec * 1000) {
        lastShotT = now;
        const pPath = path.join(EVID_DIR, `${id}-t${Math.round((now - tStart) / 1000)}s.png`);
        await page.screenshot({ path: pPath }).catch(() => {});
        screenshots.push(path.relative(path.resolve(__dirname, '..', '..'), pPath).replace(/\\/g, '/'));
      }

      // Periodic performance sampling (every 5s)
      if (now - lastPerfT >= 5000) {
        lastPerfT = now;
        const mem = await page.evaluate(() => (performance && performance.memory) ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null).catch(() => null);
        perfSamples.push({
          realSec: Math.round((now - tStart) / 1000),
          elapsed: Math.round(st.elapsed * 10) / 10,
          fpsCur: st.fps.cur,
          fpsAvg: st.fps.avg,
          fpsDrops: st.fps.drops,
          enemies: st.counts.enemies,
          bullets: st.counts.bullets,
          particles: st.counts.particles,
          pickups: st.counts.pickups,
          heapMB: mem
        });
      }

      // Decide & act
      const dec = ctrl.decide(st, now);
      await applyKeys(dec.keys);
      if (dec.useSkill && now - lastSkillPressT >= 500) {
        lastSkillPressT = now;
        await page.keyboard.down(' ').catch(() => {});
        await sleep(45);
        await page.keyboard.up(' ').catch(() => {});
      }

      if (now - lastLogT >= 2000) {
        lastLogT = now;
        decisionsLog.push({
          realSec: Math.round((now - tStart) / 1000),
          elapsed: Math.round(st.elapsed * 10) / 10,
          hp: st.player ? Math.round(st.player.hp) : 0,
          maxHp: st.player ? st.player.maxHp : 0,
          enemies: st.counts.enemies,
          near: st.enemies.filter(e => e.d < 90).length,
          keys: dec.keys.join('+'),
          angle: dec.angleDeg,
          skill: dec.useSkill,
          reason: dec.reason
        });
        writeStatus({ phase: 'running', st });
      }

      await sleep(tickMs);
    }

    if (result.outcome === 'unknown') {
      result.outcome = 'survived-target';
      const finShot = path.join(EVID_DIR, `${id}-target.png`);
      await page.screenshot({ path: finShot }).catch(() => {});
      screenshots.push(path.relative(path.resolve(__dirname, '..', '..'), finShot).replace(/\\/g, '/'));
      writeStatus({ phase: 'done', st: null });
    }

    result.realDurationSec = Math.round(((Date.now() - tStart) / 1000) * 100) / 100;
    result.skillsUsed = realSkillsUsed;
    result.stuckCount = ctrl.stuckCount;
    result.dirChanges = ctrl.dirChanges;

    if (perfSamples.length) {
      const fpsVals = perfSamples.map(s => s.fpsCur).filter(x => typeof x === 'number' && x > 0);
      result.perfSummary = {
        samples: perfSamples.length,
        avgFps: fpsVals.length ? Math.round(fpsVals.reduce((a, b) => a + b, 0) / fpsVals.length) : null,
        minFps: fpsVals.length ? Math.min(...fpsVals) : null,
        maxFpsDrops: Math.max(...perfSamples.map(s => s.fpsDrops || 0)),
        maxHeapMB: Math.max(...perfSamples.map(s => s.heapMB || 0))
      };
    }

    // Save per-session decision + perf log
    const logFile = path.join(EVID_DIR, `${id}-log.json`);
    fs.writeFileSync(logFile, JSON.stringify({ result, perfSamples, decisionsLog }, null, 2));

  } catch (err) {
    result.outcome = 'error';
    result.error = String(err && err.stack || err);
    writeStatus({ phase: 'error' });
    if (traceOnFail) {
      const trPath = path.join(EVID_DIR, `${id}-trace.zip`);
      await context.tracing.stop({ path: trPath }).catch(() => {});
    }
  } finally {
    await releaseAllKeys();
    result.endedAt = new Date().toISOString();
    if (result.outcome !== 'error' && traceOnFail) {
      await context.tracing.stop().catch(() => {});
    }
    await context.close().catch(() => {});
    if (ownBrowser) await browser.close().catch(() => {});
  }

  return result;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const opts = {};
  for (const a of args) {
    const [k, v] = a.replace(/^--/, '').split('=');
    if (k === 'mods') opts.mods = v ? v.split(',') : [];
    else if (k === 'targetRealSec' || k === 'tickMs' || k === 'screenshotIntervalSec') opts[k] = Number(v);
    else if (k === 'recordVideo') opts[k] = v !== 'false';
    else opts[k] = v;
  }
  runSession(opts).then(r => {
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.outcome === 'error' ? 1 : 0);
  });
}

module.exports = { runSession, EVID_DIR: DEFAULT_EVID_DIR };

