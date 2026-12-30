// Multiplayer link: a room on the server, what everyone in it has announced, and car positions as they arrive.
const ONLINE = 'https://buggy-dust-rally.onrender.com';        // address of the server that hosts shared races, shown on copies of the page that have none
class Net {
  constructor(on) { this.on = on; this.peers = new Map(); this.id = 0; this.code = ''; }
  static get here() { return /^https?:$/.test(location.protocol) && !window.claude; }       // the shared page on claude.ai has no server behind it
  get host() { return this.code ? Math.min(...this.peers.keys()) : 0; }
  get lead() { return !!this.code && this.host === this.id; }
  get mine() { return this.peers.get(this.id); }
  connect() {
    if (this.ws && this.ws.readyState < 2) return this.ready;
    return this.ready = new Promise((ok, no) => {
      const w = this.ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws'), slow = setTimeout(() => { w.close(); no(Error('slow')); }, 70000);
      w.onopen = () => { clearTimeout(slow); ok(); }; w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.take(m); };
      w.onclose = () => { clearTimeout(slow); no(Error('closed')); if (this.ws !== w) return; const was = this.code; this.code = ''; this.peers.clear(); if (was) this.on.lost(); };
    });
  }
  echo() { this.send({ t: 'e', n: performance.now() }); }      // measures the trip to the server and back
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  async join(o, p) { await this.connect(); this.send({ t: 'join', ...o, p }); }
  leave() { this.send({ t: 'leave' }); this.code = ''; this.peers.clear(); }
  set(p) { if (!this.code) return; Object.assign(this.mine, p); this.send({ t: 'p', p }); }
  take(m) {
    if (m.t === 'e') { const d = (performance.now() - m.n) / 2000; if (d >= 0 && d < 2) this.lat = this.lat === undefined ? d : Math.min(d, this.lat * 1.15 + .002); }
    else if (m.t === 'in') { this.id = m.id; this.code = m.room; this.peers = new Map(m.peers.map(q => [q.id, q.p])); this.on.room(true); }
    else if (m.t === 'no') this.on.refused(m.why);
    else if (!this.code) return;
    else if (m.t === 'p') { const q = this.peers.get(m.id); if (q) Object.assign(q, m.p); else this.peers.set(m.id, m.p); this.on.room(false); }
    else if (m.t === 'left') { this.peers.delete(m.id); this.on.left(m.id); this.on.room(false); }
    else if (m.t === 's') this.on.state(m);
  }
}
