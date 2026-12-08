const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = path.resolve(ROOT, rel);
  if (!full.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(full, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(full);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});

server.listen(0, '127.0.0.1', () => {
  const { port } = server.address();
  console.log(`Temporary test server running at:`);
  console.log(`  http://127.0.0.1:${port}/index.html?test=oxidation-snap`);
  console.log(`  http://127.0.0.1:${port}/index.html?test=mask-exposure`);
  console.log(`  http://127.0.0.1:${port}/index.html?debug=hand-align&hand=right`);
  console.log(`  http://127.0.0.1:${port}/index.html?debug-hand-align&hand=right`);
  console.log(`Press Ctrl+C to stop.`);
});
