'use strict';
// Graba en la portada la versión, la fecha de Argentina y la persona que commitea.
// Grok y Cursor no se muestran: si el autor configurado es un agente, se usa el último humano del historial.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');

function git(args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

const AGENT = /grok|cursor|cursoragent|xai/i;

function humanName() {
  let name = '';
  try { name = git(['config', '--local', 'user.name']); } catch (e) {}
  if (name && !AGENT.test(name)) return name;
  let log = '';
  try { log = git(['log', '-40', '--format=%an']); } catch (e) {}
  const found = log.split(/\r?\n/).map(s => s.trim()).find(s => s && !AGENT.test(s));
  return found || 'Tincho García';
}

function stampDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date());
  const get = t => parts.find(p => p.type === t).value;
  return get('day') + '/' + get('month') + '/' + get('year') + ' - ' + get('hour') + ':' + get('minute') + ' hs';
}

function stampFile(file, name, date) {
  const full = path.join(root, file);
  const html = fs.readFileSync(full, 'utf8');
  const ver = (html.match(/VER:\s*([0-9]+\.[0-9]+)/) || [,'1.370'])[1];
  const safe = String(name).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const next = '<span class="cover-meta">VER: ' + ver + ' | Publicado: ' + date + '</span><span class="cover-author">' + safe + '</span>';
  const re = /<div class="cover-version">[\s\S]*?<\/div>/;
  if (!re.test(html)) throw new Error('falta .cover-version en ' + file);
  const updated = html.replace(re, '<div class="cover-version">' + next + '</div>');
  if (updated !== html) fs.writeFileSync(full, updated);
}

const name = humanName();
const date = stampDate();
for (const f of ['index.html', 'index-all.html']) stampFile(f, name, date);
process.stdout.write(name + ' | ' + date + '\n');
