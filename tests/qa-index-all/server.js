// QA audit server for index-all.html ONLY.
// Serves the repository as-is and injects an introspection hook into index-all.html
// when the URL contains ?deep=1. The game file on disk is never modified.
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const port = Number(process.env.PORT || 4180);

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ico': 'image/x-icon'
};

// Injected INSIDE the game IIFE (same technique as tests/deep/server.js).
const HOOK = `
window.__deep={
  run:function(code){return eval(code)},
  snap:function(){return {
    state:state,elapsed:elapsed,kills:kills,coins:coins,level:level,xp:xp,xpNeed:xpNeed,
    enemies:enemies.length,bullets:bullets.length,particles:particles.length,pickups:pickups.length,
    gems:pickups.filter(function(p){return p.type==='gem'}).length,
    brks:brks.length,zones:zones.length,events:events.length,
    choiceOpts:choice?choice.opts.map(function(o){return o.type+':'+(o.id||'')}):null,
    finalBoss:finalBoss?{name:finalBoss.K.name,hp:finalBoss.hp,maxHp:finalBoss.maxHp,x:finalBoss.x,y:finalBoss.y}:null,
    player:player?{x:player.x,y:player.y,hp:player.hp,maxHp:player.maxHp,inv:player.inv,r:player.r,dead:!!player.dead}:null,
    gear:{w:gear.w.map(function(w){return [w.id,w.lv,!!w.evo]}),p:gear.p.map(function(p){return [p.id,p.lv]})},
    fps:{cur:fpsCur,avg:fpsAvg,drops:fpsDrops},
    map:selectedMap,diff:selectedDiff,char:selectedChar,
    music:SFX.music.info()
  }},
  stopSpawns:function(){if(!this._orig)this._orig={spawnCluster:spawnCluster,ringEvent:ringEvent,quietRing:quietRing,spawnGuardian:spawnGuardian,spawnFinal:spawnFinal};spawnCluster=function(){};ringEvent=function(){};quietRing=function(){};spawnGuardian=function(){};spawnFinal=function(){};events=[]},
  restoreSpawns:function(){if(this._orig){spawnCluster=this._orig.spawnCluster;ringEvent=this._orig.ringEvent;quietRing=this._orig.quietRing;spawnGuardian=this._orig.spawnGuardian;spawnFinal=this._orig.spawnFinal}},
  clearEnemies:function(){enemies.length=0;finalBoss=null},
  clearPickups:function(){pickups.length=0},
  resetWeapons:function(){gear.w.length=0;gear.p.length=0;recalc()},
  give:function(id){addWeapon(id);recalc();return gear.w[gear.w.length-1]},
  givePassive:function(id,lv){var p=getP(id);if(!p){gear.p.push({id:id,lv:1});p=gear.p[gear.p.length-1]}p.lv=lv||p.lv;recalc();return p},
  maxWeapon:function(id){var w=getW(id)||addWeapon(id);w.lv=WMAX;w.evo=true;w.p=wparams(w);recalc();return w},
  addDummy:function(kind,x,y,hp){var e=makeEnemy(kind||'moth',x,y);e.hp=e.maxHp=hp||1e9;e.sp=0;e.dmg=0;e.tr='';enemies.push(e);return e},
  hurt:function(e,d){damageEnemy(e,d,0,0)},
  hurtPlayer:function(d){hurtPlayer(d)},
  spawnBoss:function(){spawnFinal();return finalBoss?{name:finalBoss.K.name,hp:finalBoss.hp}:null},
  spawnGuardian:function(hp){spawnGuardian(hp||800);return enemies.filter(function(e){return e.pat}).length},
  setElapsed:function(t){elapsed=t},
  setGems:function(n){pickups=pickups.filter(function(p){return p.type!=='gem'});for(var i=0;i<n;i++)pickups.push({type:'gem',x:player.x+((i%40)-20)*30,y:player.y+(Math.floor(i/40)-5)*30,v:1,t:0,pull:false,sp:0})},
  frame:function(dt){update(dt||1/60);render()},
  weaponInfo:function(){return gear.w.map(function(w){var p=w.p;return {id:w.id,lv:w.lv,evo:!!w.evo,p:JSON.parse(JSON.stringify(p))}})},
  spawnAllKinds:function(){return Object.keys(KIND)},
  spawnKind:function(kind,n){n=n||1;var out=[];for(var i=0;i<n;i++){var a=Math.random()*Math.PI*2;var e=makeEnemy(kind,player.x+Math.cos(a)*60,player.y+Math.sin(a)*60);e.sp=0;e.dmg=0;e.tr='';enemies.push(e);out.push(e)}return out.length},
  capEnemies:function(n){n=n||MAX_EN;while(enemies.length<n){var e=makeEnemy('moth',player.x+Math.random()*400-200,player.y+Math.random()*300-150);e.sp=0;e.dmg=0;enemies.push(e)}return enemies.length},
  forceChest:function(){pendChest=1;openChoice();return {state:state,chest:!!(choice&&choice.chest)}},
  setProtections:function(o){if(!player)return;if(o.hp!=null)player.hp=o.hp;if(o.inv!=null)player.inv=o.inv;if(o.shield!=null)shieldLeft=o.shield;if(o.revive!=null)reviveLeft=o.revive},
  setCombo:function(n){combo=n;comboT=4},
  finishRun:function(won){finish(!!won)},
  teleport:function(x,y){if(player){player.x=x;player.y=y}},
  skillNow:function(){useSkill()},
  counts:function(){return {enemies:enemies.length,bullets:bullets.length,particles:particles.length,pickups:pickups.length,rings:rings.length,numbers:numbers.length,fireflies:fireflies.length,brks:brks.length,zones:zones.length,events:events.length}},
  hudSnapshot:function(){var d=hudC.getImageData(0,0,hudCv.width,hudCv.height).data;var s=0;for(var i=3;i<d.length;i+=4)if(d[i]>0)s++;return {w:hudCv.width,h:hudCv.height,nonEmpty:s}}
};
`;

http.createServer((req, res) => {
  let u = decodeURIComponent((req.url || '/').split('?')[0]);
  const q = (req.url || '').split('?')[1] || '';
  if (u === '/' || u === '/qa') u = '/index-all.html';
  const safe = path.normalize(u).replace(/^([.][.][/\\])+/, '');
  const file = path.resolve(root, '.' + safe);
  if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    let out = data;
    if (file.endsWith('index-all.html') && /(^|&)deep=1(&|$)/.test(q)) {
      const html = data.toString('utf8');
      const marker = 'requestAnimationFrame(t=>{last=t;loop(t)});';
      if (html.includes(marker)) out = Buffer.from(html.replace(marker, HOOK + marker), 'utf8');
    }
    res.writeHead(200, {
      'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Accept-Ranges': 'bytes'
    });
    res.end(out);
  });
}).listen(port, '127.0.0.1', () => console.log('qa server ' + port));
