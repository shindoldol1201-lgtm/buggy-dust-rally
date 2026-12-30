// Serves the game and relays multiplayer rooms. State lives in memory only: a room exists while someone is in it.
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), { WebSocketServer } = require('ws');
const ROOT = path.join(__dirname, '..'), PORT = process.env.PORT || 3000, FULL = 6;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' }, files = {};
for (const f of fs.readdirSync(ROOT)) { const t = TYPES[path.extname(f)]; if (!t) continue; const raw = fs.readFileSync(path.join(ROOT, f)); files['/' + f] = { t, raw, gz: zlib.gzipSync(raw, { level: 9 }), tag: '"' + crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16) + '"' }; }
files['/'] = files['/index.html'];

const server = http.createServer((q, r) => {
  const p = q.url.split('?')[0]; if (p === '/healthz') return r.end('ok');
  const f = files[p]; if (!f || (q.method !== 'GET' && q.method !== 'HEAD')) { r.writeHead(f ? 405 : 404, { 'content-type': 'text/plain; charset=utf-8' }); return r.end('없는 주소입니다'); }
  const h = { 'content-type': f.t, etag: f.tag, 'cache-control': 'no-cache', vary: 'accept-encoding', 'x-content-type-options': 'nosniff' };
  if (q.headers['if-none-match'] === f.tag) { r.writeHead(304, h); return r.end(); }
  const gz = /\bgzip\b/.test(q.headers['accept-encoding'] || ''), b = gz ? f.gz : f.raw; if (gz) h['content-encoding'] = 'gzip'; h['content-length'] = b.length; r.writeHead(200, h); r.end(q.method === 'HEAD' ? undefined : b);
});

const rooms = new Map(), wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8192, perMessageDeflate: false }); let next = 1;
const send = (s, m) => { if (s.readyState === 1 && s.bufferedAmount < 65536) s.send(typeof m === 'string' ? m : JSON.stringify(m)); };
const cast = (room, m, but) => { const t = JSON.stringify(m); for (const s of room.values()) if (s !== but) send(s, t); };
const code = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let c; do c = Array.from({ length: 4 }, () => A[crypto.randomInt(A.length)]).join(''); while (rooms.has(c)); return c; };
const obj = v => v && typeof v === 'object' && !Array.isArray(v);
function leave(s) { const m = rooms.get(s.room); if (!m) return; m.delete(s.id); cast(m, { t: 'left', id: s.id }); if (!m.size) rooms.delete(s.room); s.room = null; }
wss.on('connection', s => {
  s.id = next++; s.alive = true; s.budget = 120; s.p = {};
  s.on('pong', () => { s.alive = true; }); s.on('error', () => {}); s.on('close', () => leave(s));
  s.on('message', d => {
    if (--s.budget < 0) return; let m; try { m = JSON.parse(d); } catch { return; } if (!obj(m)) return; const room = rooms.get(s.room);
    if (m.t === 's' && room) return cast(room, { t: 's', id: s.id, s: m.s, a: m.a, r: m.r, l: m.l }, s);
    if (m.t === 'p' && room && obj(m.p)) { const p = { ...s.p, ...m.p }; if (JSON.stringify(p).length > 3000) return; s.p = p; return cast(room, { t: 'p', id: s.id, p: m.p }, s); }
    if (m.t === 'join') {
      leave(s); let c = String(m.room || '').toUpperCase(), open = !!m.make; if (m.quick) { c = [...rooms].find(([, r]) => r.open && r.size < FULL)?.[0]; if (!c) open = true; }
      if (open) { if (rooms.size > 500) return send(s, { t: 'no', why: 'busy' }); c = code(); rooms.set(c, Object.assign(new Map(), { open: !!m.quick || !m.hidden })); }
      const r = rooms.get(c); if (!r) return send(s, { t: 'no', why: 'none' }); if (r.size >= FULL) return send(s, { t: 'no', why: 'full' });
      s.p = obj(m.p) && JSON.stringify(m.p).length < 3000 ? m.p : {}; s.room = c; cast(r, { t: 'p', id: s.id, p: s.p }); r.set(s.id, s); return send(s, { t: 'in', id: s.id, room: c, peers: [...r.values()].map(q => ({ id: q.id, p: q.p })) });
    }
    if (m.t === 'e') return send(s, { t: 'e', n: m.n });
    if (m.t === 'leave') leave(s);
  });
});
setInterval(() => { for (const s of wss.clients) s.budget = Math.min(120, s.budget + 60); }, 1000);
setInterval(() => { for (const s of wss.clients) { if (!s.alive) { s.terminate(); continue; } s.alive = false; s.ping(); } }, 25000);
server.listen(PORT, () => console.log('listening on ' + PORT));
