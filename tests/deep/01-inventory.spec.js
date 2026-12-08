const { test, expect } = require('@playwright/test');
const { chromium, openDeep } = require('./helpers');

let browser, h, page;
test.beforeAll(async () => { browser = await chromium.launch(); h = await openDeep(browser); page = h.page; });
test.afterAll(async () => { await h.ctx.close(); await browser.close(); });

test('Inventario real: mapas, dificultades, personajes, armas, pasivos, evoluciones, enemigos y jefes', async () => {
  const inv = await page.evaluate(() => window.__deep.run(`({
    maps: MAPS.map(m=>({id:m.id,name:m.name,bossT:m.bossT,group:m.group||'clasico'})),
    diffs: DIFFS.map(d=>({id:d.id,name:d.name,hp:d.hp,dmg:d.dmg,spawn:d.spawn,xp:d.xp,coin:d.coin})),
    chars: CHARS.map(c=>({id:c.id,name:c.name,weapon:c.weapon,skill:!!SKILLS[c.id],unlockMap:c.unlockMap||null,price:c.price||0})),
    weapons: Object.keys(WDEF),
    weaponData: Object.fromEntries(Object.entries(WDEF).map(([k,w])=>[k,{name:w.name,evo:w.evo?{need:w.evo.need,name:w.evo.name}:null,base:w.base,ups:w.ups.length}])),
    passives: Object.fromEntries(Object.entries(PDEF).map(([k,p])=>[k,{name:p.name,max:p.max,desc:p.desc}])),
    finals: Object.entries(FINALS).map(([map,f])=>({map,id:f.id,name:f.name,hp:f.hp,dmg:f.dmg,minion:f.minion})),
    kinds: Object.keys(KIND),
    kindStats: Object.fromEntries(Object.entries(KIND).map(([k,v])=>[k,{name:v.name,hp:v.hp,r:v.r,dmg:v.dmg,boss:!!v.boss,final:!!v.final,mini:!!v.mini}])),
    constants: {DURATION, MAX_EN, MAXW, MAXP, WMAX, XP_RATE, FINAL_HP_MUL, ENEMY_DAMAGE_MULTIPLIER, MAP_STEP},
    skills: Object.keys(SKILLS), relics: RELICS.map(r=>r.id), shop: SHOP.map(s=>s.id),
    sets: Object.keys(SETS), meta: {keys:Object.keys(meta), bank:meta.bank},
    gemCapSource: (function(){try{return typeof DROP_GEM_CAP!=='undefined'?DROP_GEM_CAP:null}catch(e){return null}})(),
  })`));

  // Conteos reales (se informan en el reporte)
  expect(inv.maps.length, 'mapas').toBe(10);
  expect(inv.diffs.length, 'dificultades').toBe(3);
  expect(inv.chars.length, 'personajes').toBe(16);
  expect(inv.weapons.length, 'armas').toBe(15);
  expect(Object.keys(inv.passives).length, 'pasivos').toBe(11);
  expect(inv.finals.length, 'jefes finales').toBe(10);
  expect(inv.kinds.length, 'clases de enemigo (incluye jefes/minis)').toBe(302);
  expect(inv.constants.DURATION).toBe(1800);
  expect(inv.constants.MAX_EN).toBe(560);
  expect(inv.constants.MAXW).toBe(6);
  expect(inv.constants.MAXP).toBe(6);
  expect(inv.constants.WMAX).toBe(8);
  expect(inv.constants.ENEMY_DAMAGE_MULTIPLIER).toBe(2.75);

  // Integridad referencial
  const mapIds = new Set(inv.maps.map(m => m.id));
  for (const f of inv.finals) expect(mapIds.has(f.map), `final ${f.id} sin mapa ${f.map}`).toBeTruthy();
  expect(new Set(inv.finals.map(f => f.id)).size).toBe(10);
  const evo = Object.entries(inv.weaponData).filter(([, w]) => w.evo);
  expect(evo.length, 'evoluciones').toBe(15);
  for (const [id, w] of evo) {
    expect(inv.passives[w.evo.need], `${id} evoluciona con pasivo inexistente ${w.evo.need}`).toBeTruthy();
    expect(w.evo.name.length).toBeGreaterThan(3);
  }
  // Cada personaje tiene arma y habilidad válidas
  for (const c of inv.chars) {
    expect(inv.weapons.includes(c.weapon), `${c.id}: arma ${c.weapon} inexistente`).toBeTruthy();
    expect(c.skill, `${c.id}: sin habilidad`).toBeTruthy();
  }
  // Cada jefe final existe como KIND y tiene sprites
  for (const f of inv.finals) {
    expect(inv.kindStats[f.id], `KIND de jefe ${f.id}`).toBeTruthy();
    expect(inv.kindStats[f.id].final, `${f.id} no marcado final`).toBe(true);
    expect(inv.sets.includes(f.id), `sin SETS para ${f.id}`).toBe(true);
  }
  // Todos los KIND tienen datos numéricos válidos y sprite
  const bad = [];
  for (const [k, v] of Object.entries(inv.kindStats)) {
    if (!(v.hp > 0) || !(v.r > 0) || !(v.dmg >= 0) || !Number.isFinite(v.hp)) bad.push(k);
    if (!inv.sets.includes(k)) bad.push('sinSet:' + k);
  }
  expect(bad, 'enemigos con datos inválidos o sin sprite: ' + bad.slice(0, 20).join(',')).toEqual([]);

  console.log('INVENTARIO', JSON.stringify({
    mapas: inv.maps.map(m => `${m.id}(jefe ${m.bossT}s)`),
    dificultades: inv.diffs.map(d => `${d.id} hp x${d.hp} dmg x${d.dmg}`),
    personajes: inv.chars.length, armas: inv.weapons, pasivos: Object.keys(inv.passives),
    evoluciones: evo.map(([id, w]) => `${id}->${w.evo.name} (${w.evo.need})`),
    jefes: inv.finals.map(f => `${f.map}:${f.name}`), clasesEnemigo: inv.kinds.length,
    habilidades: inv.skills.length, reliquias: inv.relics.length, tienda: inv.shop,
    constantes: inv.constants,
  }, null, 2));
});

test('Estadísticas de armas: niveles 1..8 y evolución sin NaN ni valores imposibles', async () => {
  const report = await page.evaluate(() => window.__deep.run(`(()=>{
    const out={};
    for(const id in WDEF){
      const w={id,lv:1,evo:false,cd:0,a:0};
      const rows=[];
      for(let lv=1;lv<=WMAX;lv++){w.lv=lv;w.evo=false;w.p=wparams(w);rows.push(JSON.parse(JSON.stringify(w.p)))}
      w.lv=WMAX;w.evo=true;w.p=wparams(w);const evo=JSON.parse(JSON.stringify(w.p));
      out[id]={rows,evo};
    }
    return out;
  })()`));
  const problems = [];
  for (const [id, d] of Object.entries(report)) {
    for (const [i, p] of d.rows.entries()) {
      for (const [k, v] of Object.entries(p)) {
        if (typeof v === 'number' && (!Number.isFinite(v) || v < 0)) problems.push(`${id} lv${i + 1} ${k}=${v}`);
      }
    }
    for (const [k, v] of Object.entries(d.evo)) {
      if (typeof v === 'number' && (!Number.isFinite(v) || v < 0)) problems.push(`${id} evo ${k}=${v}`);
    }
  }
  expect(problems, problems.join('\n')).toEqual([]);

  // Progresión monótona de daño por nivel para armas con 'dmg' explícito
  const nonMonotonic = [];
  for (const [id, d] of Object.entries(report)) {
    const dmgs = d.rows.map(p => p.dmg).filter(v => typeof v === 'number');
    if (dmgs.length !== d.rows.length) continue;
    for (let i = 1; i < dmgs.length; i++) if (dmgs[i] < dmgs[i - 1]) nonMonotonic.push(`${id}: ${dmgs[i - 1]} -> ${dmgs[i]} en nivel ${i + 1}`);
  }
  console.log('DAMAGE_PROGRESSION_ISSUES', nonMonotonic);
  expect(nonMonotonic, 'armas cuyo daño baja al subir de nivel').toEqual([]);
});
