const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 4173);
const types = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.svg':'image/svg+xml','.json':'application/json','.wav':'audio/wav','.mp3':'audio/mpeg','.woff':'font/woff','.woff2':'font/woff2','.ico':'image/x-icon'};
http.createServer((req,res)=>{
  let u = decodeURIComponent((req.url||'/').split('?')[0]);
  if(u === '/') u = '/index.html';
  const safe = path.normalize(u).replace(/^([.][.][/\\])+/, '');
  const file = path.resolve(root, '.' + safe);
  if(!file.startsWith(root)){ res.writeHead(403); res.end(); return; }
  fs.readFile(file,(err,data)=>{
    if(err){ res.writeHead(404); res.end('Not found'); return; }
    let out = data;
    const base = path.basename(file).toLowerCase();
    if (base === 'index.html' || base === 'index-all.html') {
      let html = data.toString('utf8');
      const hook = "window.__pw=Object.assign(()=>({state,elapsed,kills,coins,level,xp,xpNeed,player:player?{x:player.x,y:player.y,hp:player.hp,maxHp:player.maxHp,inv:player.inv,dead:!!player.dead}:null,enemies:enemies.length,gearW:gear.w.length,gearP:gear.p.length,paused:state==='paused'}),{act:{damage(n){if(player){player.hp=Math.max(1,player.hp-n);}return window.__pw();},gainXp(n){gainXp(n);return window.__pw();},addCoins(n){coins+=n;return window.__pw();},forceChest(){pendChest=1;openChoice();return {state,chest:!!(choice&&choice.chest)};},finish(won){state='playing';if(player){player.hp=0;player.dead=true;}finish(won);return {state,hidden:document.getElementById('endOverlay').classList.contains('hidden')};}}});";
      if (html.includes('requestAnimationFrame(t=>{last=t;loop(t)});')) {
        html = html.replace('requestAnimationFrame(t=>{last=t;loop(t)});', hook + 'requestAnimationFrame(t=>{last=t;loop(t)});');
        out = Buffer.from(html, 'utf8');
      }
    }
    res.writeHead(200, {'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store'});
    res.end(out);
  });
}).listen(port, '127.0.0.1', ()=> console.log('server ' + port));
