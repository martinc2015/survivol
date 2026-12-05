// Extracts the complete content inventory directly from the running index-all.html build.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const BASE = process.env.QA_BASE || 'http://127.0.0.1:4180';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/index-all.html?test=1&deep=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__deep, null, { timeout: 20000 });

  const data = await page.evaluate(() => {
    const g = c => window.__deep.run(c);
    return g(`(function(){
      const out={};
      out.meta={file:'index-all.html',title:document.title,lang:LANG,metaKey:META_KEY,cfgKey:CFG_KEY,
        constants:{DURATION:typeof DURATION!=='undefined'?DURATION:null,MAX_EN:typeof MAX_EN!=='undefined'?MAX_EN:null,MAP_STEP,XP_RATE:typeof XP_RATE!=='undefined'?XP_RATE:null,FINAL_HP_MUL:typeof FINAL_HP_MUL!=='undefined'?FINAL_HP_MUL:null,ENEMY_DAMAGE_MULTIPLIER:typeof ENEMY_DAMAGE_MULTIPLIER!=='undefined'?ENEMY_DAMAGE_MULTIPLIER:null,COIN_RATE,RUN_STIPEND,MAP_COIN_STEP,MAXW,MAXP,WMAX,PLAYER_R:typeof PLAYER_R!=='undefined'?PLAYER_R:null}};
      out.maps=MAPS.map(m=>({id:m.id,name:m.name,group:m.group||'clasico',bossT:m.bossT,tierIdx:m.tierIdx,hp:m.hp,spawn:m.spawn,maze:!!m.maze,lane:!!m.lane,dens:m.dens,unlock:m.unlock||null,rings:(m.rings||[]).slice(),brk:(m.brk||[]).map(b=>b[0])}));
      out.diffs=DIFFS.map(d=>({id:d.id,name:d.name,hp:d.hp,dmg:d.dmg,spawn:d.spawn,coin:d.coin,xp:d.xp}));
      out.chars=CHARS.map(c=>({id:c.id,name:c.name,hp:c.hp,speedMul:c.speedMul,fireRateMul:c.fireRateMul,weapon:c.weapon,price:c.price||0,unlockMap:c.unlockMap||null,bonus:c.bonus||{},skill:c.skill}));
      out.weapons=Object.keys(WDEF).map(id=>({id,name:WDEF[id].name,ex:!!WDEF[id].ex,evo:{need:WDEF[id].evo.need,name:WDEF[id].evo.name,desc:WDEF[id].evo.desc},base:WDEF[id].base}));
      out.passives=Object.keys(PDEF).map(id=>({id,name:PDEF[id].name,max:PDEF[id].max,desc:PDEF[id].desc}));
      out.kinds=Object.keys(KIND).map(id=>({id,name:KIND[id].name||id,hp:KIND[id].hp,dmg:KIND[id].dmg,boss:!!KIND[id].boss,final:!!KIND[id].final,mini:!!KIND[id].mini,map:KIND[id].map||null}));
      out.finals=Object.keys(FINALS).map(m=>({map:m,id:FINALS[m].id,name:FINALS[m].name,hp:FINALS[m].hp,dmg:FINALS[m].dmg,minion:FINALS[m].minion}));
      out.minisByMap={};for(const m in MINI_BY)out.minisByMap[m]=MINI_BY[m].map(q=>q.id);
      out.mods=MODS.map(m=>({id:m.id,name:m.n[0],desc:m.d[0],bonus:m.b}));
      out.achs={total:ACHS.length,ids:ACHS.map(a=>a.id)};
      out.itemsUnlock=Object.keys(ITEM_UNLOCK).map(id=>({id,ach:ITEM_UNLOCK[id].ach}));
      out.mdef=Object.keys(MDEF).map(id=>({id,name:MDEF[id].name,max:MDEF[id].max,base:MDEF[id].base,cat:MDEF[id].cat}));
      out.wx=Object.keys(WXDEF).map(m=>({map:m,ids:(WXDEF[m]||[]).map(x=>x.id)}));
      out.skills=Object.keys(SKILLS);
      out.enemiesByMap={};for(const m of MAPS)out.enemiesByMap[m.id]=besIds(m.id);
      out.sets=Object.keys(SETS).length;
      out.sfx={theme:SFX.music.info()};
      out.balance={COIN_RATE,XP_RATE,MAP_STEP,FINAL_HP_MUL,ENEMY_DAMAGE_MULTIPLIER,RUN_STIPEND,MAP_COIN_STEP};
      return out;
    })()`);
  });

  const outFile = path.resolve(__dirname, 'inventory.json');
  fs.writeFileSync(outFile, JSON.stringify(data, null, 2));
  console.log('maps', data.maps.length, data.maps.map(m => m.id + (m.group === 'pesadilla' ? '*' : '')).join(','));
  console.log('chars', data.chars.length, data.chars.map(c => c.id).join(','));
  console.log('weapons', data.weapons.length, data.weapons.map(w => w.id).join(','));
  console.log('passives', data.passives.length, data.passives.map(p => p.id).join(','));
  console.log('kinds', data.kinds.length, '| finals', data.finals.length, '| achs', data.achs.total, '| skills', data.skills.length, '| sets', data.sets);
  console.log('mods', data.mods.map(m => m.id).join(','));
  console.log('minis per map', Object.entries(data.minisByMap).map(([k, v]) => k + ':' + v.length).join(' '));
  console.log('enemies per map', Object.entries(data.enemiesByMap).map(([k, v]) => k + ':' + v.length).join(' '));
  console.log('written', outFile);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
