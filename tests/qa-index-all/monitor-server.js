const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const port = Number(process.env.MONITOR_PORT || 4190);
const root = path.resolve(__dirname);
const evidDir = path.join(root, 'gameplay-evidencias', 'phase4');

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json'
};

function listStatusFiles() {
  try {
    if (!fs.existsSync(evidDir)) return [];
    return fs.readdirSync(evidDir)
      .filter(f => f.endsWith('-status.json'))
      .map(f => {
        try {
          const raw = fs.readFileSync(path.join(evidDir, f), 'utf8');
          return JSON.parse(raw);
        } catch (e) { return null; }
      })
      .filter(Boolean);
  } catch (e) { return []; }
}

function listResultFiles() {
  try {
    return fs.readdirSync(root)
      .filter(f => f.startsWith('run-long30m-all-maps-guardian') && f.endsWith('-results.json'))
      .map(f => {
        try {
          const raw = fs.readFileSync(path.join(root, f), 'utf8');
          return { file: f, data: JSON.parse(raw) };
        } catch (e) { return { file: f, data: null, error: String(e) }; }
      });
  } catch (e) { return []; }
}

const server = http.createServer((req, res) => {
  const u = (req.url || '/').split('?')[0];
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (u === '/api/status') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ statusFiles: listStatusFiles(), resultFiles: listResultFiles(), serverTime: new Date().toISOString() }));
    return;
  }
  let filePath = u === '/' ? '/monitor/index.html' : u;
  const safe = path.normalize(filePath).replace(/^([.][.][/\\])+/, '');
  const file = path.resolve(root, '.' + safe);
  if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()] || 'text/plain', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});

server.listen(port, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${port}/`;
  console.log('Monitor server running at', url);
  // Try to open browser
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : (process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
  exec(cmd, () => {});
});
