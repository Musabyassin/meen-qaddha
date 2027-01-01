// سيرفر اللعبة: بيقدّم الملفات، وبيوصل الشاشة بالموبايل عن طريق WebSocket
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { WebSocketServer } = require('ws');

const TYPES = { 'index.html': 'text/html', 'questions.json': 'application/json', 'flags.json': 'application/json', 'shapes.json': 'application/json' };
const files = {};
for (const [name, type] of Object.entries(TYPES)) {
  const raw = fs.readFileSync(path.join(__dirname, name));
  files['/' + name] = { raw, gz: zlib.gzipSync(raw), type: type + '; charset=utf-8', etag: '"' + crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16) + '"' };
}
files['/'] = files['/index.html'];

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/health') { res.writeHead(200); return res.end('ok'); }
  const f = files[url];
  if (!f || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(404); return res.end('Not found'); }
  const h = { 'Content-Type': f.type, ETag: f.etag, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff' };
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h); return res.end(); }
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (gz) h['Content-Encoding'] = 'gzip';
  const body = gz ? f.gz : f.raw;
  h['Content-Length'] = body.length;
  res.writeHead(200, h);
  res.end(req.method === 'HEAD' ? undefined : body);
});

// غرفة لكل رقم شاشة. ما بينحفظ أي شي بعد ما يطلع الكل.
const rooms = new Map();
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
server.on('upgrade', (req, sock, head) => {
  const u = new URL(req.url, 'http://x'), code = u.searchParams.get('code'), role = u.searchParams.get('role');
  let sameSite = true;
  try { sameSite = !req.headers.origin || new URL(req.headers.origin).host === req.headers.host; } catch { sameSite = false; }
  if (u.pathname !== '/ws' || !/^\d{6}$/.test(code || '') || !['screen', 'pad'].includes(role) || !sameSite || rooms.size > 2000) return sock.destroy();
  wss.handleUpgrade(req, sock, head, ws => join(ws, code, role));
});
function join(ws, code, role) {
  if (!rooms.has(code)) rooms.set(code, new Set());
  const room = rooms.get(code);
  if (room.size >= 6) { ws.send('{"full":1}'); return ws.close(); }
  Object.assign(ws, { role, alive: true, last: null, pid: null, budget: 120 });
  for (const o of room) if (o.role !== role && o.last) ws.send(o.last);
  room.add(ws);
  const cast = t => { for (const o of room) if (o !== ws && o.role !== role && o.readyState === 1) o.send(t); };
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', d => {
    if (ws.budget-- <= 0) return;
    try {
      const m = JSON.parse(d);
      if (typeof m.id !== 'string' || m.id.length > 16) return;
      m.role = role; ws.pid = m.id; ws.last = JSON.stringify(m); cast(ws.last);
    } catch {}
  });
  ws.on('close', () => { room.delete(ws); if (ws.pid) cast(JSON.stringify({ left: ws.pid })); if (!room.size) rooms.delete(code); });
}
setInterval(() => { for (const ws of wss.clients) ws.budget = 120; }, 1000).unref();
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 30000).unref();

server.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('listening'));
