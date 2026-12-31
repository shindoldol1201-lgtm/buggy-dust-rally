{
const $ = id => document.getElementById(id), LAPS = 3;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('buggy.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('buggy.' + k, JSON.stringify(v)); } catch {} } };
const opt = Object.assign({ course: 0, car: 0, level: 1, paint: 0, fill: true, nick: '레이서' + (10 + Math.random() * 90 | 0), mute: false, gfx: -1, aid: 1, ctl: 0 }, store.get('opt', {}));
const fmt = t => { const c = Math.round(t * 100), m = Math.floor(c / 6000); return m + ':' + String(Math.floor(c % 6000 / 100)).padStart(2, '0') + '.' + String(c % 100).padStart(2, '0'); };

let renderer, scene, cam, world, cars = [], me, state = 'menu', clock = 0, count = 0, lapAt = 0, bestLap = 0, order = [], view = 0, shake = 0, camYaw = 0, toastT = 0, wrong = 0, lost = 0, orbit = 2.2, bigT = 0, autopilot = false, quality = 1, post = null, pmrem, fx, ambient, frozen = false;
const camP = new THREE.Vector3(), look = new THREE.Vector3();

// ---------- input
const key = { left: 0, right: 0, up: 0, down: 0, drift: 0, boost: 0 };
let touch = matchMedia('(pointer:coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(hover:hover)').matches), pad = 0;
const MAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'drift', ShiftLeft: 'boost', ShiftRight: 'boost', KeyX: 'boost' };
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey) full();
  if (MAP[e.code]) setTouch(false);
  if (state === 'menu' || state === 'done' || e.ctrlKey || e.metaKey) return;
  if (MAP[e.code] && state !== 'pause') { key[MAP[e.code]] = 1; e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'KeyR' && state === 'race') respawn(me);
  if (e.code === 'KeyC') view = (view + 1) % 3;
  if (e.code === 'KeyP' || e.code === 'Escape') !$('panel').hidden ? resume() : pause();
});
addEventListener('keyup', e => { if (MAP[e.code]) key[MAP[e.code]] = 0; });
const clearKeys = () => { for (const k in key) key[k] = 0; for (const b of $('touch').children) b.classList.remove('on'); pad = 0; fingers.clear(); steerNow(); };
// Touch controls appear as soon as a finger is used, and leave when driving keys are.
function setTouch(v) {
  if (touch === v) return; touch = v; control();
  $('touch').hidden = !v || $('hud').hidden; document.body.classList.toggle('touching', v);
}
addEventListener('pointerdown', e => e.pointerType === 'touch' && setTouch(true), true);
const knob = $('pad').querySelector('i');
// Three ways to steer on a phone: arrow buttons, tilting the phone, or sliding a thumb from wherever it lands.
const ARROWS = 0, TILT = 1, SLIDE = 2, fingers = new Map(), zone = $('steer');
function steerNow() {
  const f = [...fingers.values()].pop(); pad = 0; let l = 0, r = 0;
  if (f && opt.ctl === ARROWS) { l = +(f.x < ($('aL').getBoundingClientRect().right + $('aR').getBoundingClientRect().left) / 2); r = 1 - l; }
  if (f && opt.ctl === SLIDE) { const d = clamp((f.x - f.x0) / 60, -1, 1); if (Math.abs(f.x - f.x0) > 60) f.x0 = f.x - Math.sign(d) * 60; pad = Math.abs(d) < .06 ? 0 : -d; const q = zone.getBoundingClientRect(); $('pad').style.left = Math.max(98, f.x0 - q.left) + 'px'; $('pad').style.top = f.y0 - q.top + 'px'; knob.style.transform = `translateX(${d * 60}px)`; }
  else { $('pad').style.left = $('pad').style.top = knob.style.transform = ''; }
  key.left = l; key.right = r; $('aL').classList.toggle('on', !!l); $('aR').classList.toggle('on', !!r); $('pad').classList.toggle('on', !!f);
}
zone.addEventListener('pointerdown', e => { e.preventDefault(); try { zone.setPointerCapture(e.pointerId); } catch {} fingers.set(e.pointerId, { x: e.clientX, x0: e.clientX, y0: e.clientY }); steerNow(); });
addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; steerNow(); } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (fingers.delete(e.pointerId)) steerNow(); });
let tilt = 0, tiltAt = 0, tiltAsked = false;
function onTilt(e) {
  if (e.beta === null || e.gamma === null) return; const R = Math.PI / 180, b = e.beta * R, c = e.gamma * R, a = (screen.orientation?.angle ?? window.orientation ?? 0) * R;
  const ux = -Math.cos(b) * Math.sin(c), uy = Math.sin(b), t = Math.asin(clamp(ux * Math.cos(a) - uy * Math.sin(a), -1, 1)) / R;      // how far the right edge of the screen is raised
  tilt = Math.abs(t) < 2 ? 0 : clamp((t - Math.sign(t) * 2) / 22, -1, 1); tiltAt = performance.now();
}
// iPhones hand out the sensor only when asked during a tap
async function askTilt() { if (tiltAsked || opt.ctl !== TILT || !touch) return; tiltAsked = true; try { if (window.DeviceOrientationEvent?.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') { tiltAsked = false; return; } } catch { tiltAsked = false; return; } addEventListener('deviceorientation', onTilt); }
addEventListener('click', askTilt);       // after the button's own handler, so picking 기울이기 asks at once
function control() { $('touch').dataset.m = opt.ctl; $('ctlSet').hidden = !touch; clearKeys(); keysText(); }
function noTilt() { opt.ctl = ARROWS; [...$('ctl').children].forEach((b, i) => b.setAttribute('aria-pressed', i === ARROWS)); control(); say('기울기 센서를 쓸 수 없어 화살표로 바꿨습니다', 3); }
for (const b of $('touch').querySelectorAll('button')) {
  const k = b.dataset.k, set = v => e => { e.preventDefault(); key[k] = v; b.classList.toggle('on', !!v); };
  b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(0));
}
$('touch').addEventListener('contextmenu', e => e.preventDefault());
for (const n of ['touchstart', 'touchmove']) $('touch').addEventListener(n, e => e.preventDefault(), { passive: false });

// ---------- full screen
let fullAt = -9999; const isFull = () => document.fullscreenElement || document.webkitFullscreenElement;
async function full() {
  fullAt = performance.now(); const el = document.documentElement;
  try {
    if (isFull()) { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    const go = el.requestFullscreen || el.webkitRequestFullscreen; if (!go) throw 0;
    await go.call(el, { navigationUI: 'hide' }); fullAt = performance.now();
    if (touch) try { await screen.orientation.lock('landscape'); } catch {}
  } catch { const t = '이 브라우저에서는 전체화면을 켤 수 없습니다'; $('note').textContent = t + '. 휴대폰은 가로로 돌리면 더 넓게 볼 수 있습니다.'; $('note').hidden = false; say(t, 2.5); }
}
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { fullAt = performance.now(); for (const id of ['bFull', 'mFull']) $(id).textContent = isFull() ? '전체화면 끄기' : '전체화면'; if (isFull()) $('note').hidden = true; if (renderer) resize(); });
addEventListener('blur', () => { clearKeys(); if (performance.now() - fullAt > 1200) pause(true); });
const KEYS = $('keys').textContent;
function keysText() { $('keys').textContent = touch ? '자동으로 가속합니다. ' + ['왼쪽 화살표를 눌러 방향을 바꿉니다.', '휴대폰을 핸들처럼 기울여 방향을 바꿉니다.', '화면 왼쪽을 누른 채 좌우로 밀어 방향을 바꿉니다.'][opt.ctl] + ' 꺾으면서 브레이크를 누르면 드리프트합니다.' : KEYS; }
document.addEventListener('visibilitychange', () => document.hidden && pause(true));

function drive(dt) {
  if (autopilot) { me.think(world, cars, clock, dt); return; }
  const I = me.in; let s = key.left - key.right, gas = key.down ? -1 : key.up || touch ? 1 : 0, drift = key.drift, boost = key.boost;
  let analog = false, soft = 1.5;
  if (touch && opt.ctl === SLIDE) { s = pad; analog = fingers.size > 0; } else if (touch && opt.ctl === TILT) { s = tilt; analog = true; soft = 1.15; }
  if (touch && key.down && Math.abs(s) > .5 && me.vf > 13) { drift = 1; gas = 0; }        // braking in a bend slides the tail, as phone racers do
  const gp = navigator.getGamepads && [...navigator.getGamepads()].find(p => p && p.connected);
  if (gp) { const b = i => gp.buttons[i]?.value || 0; if (Math.abs(gp.axes[0]) > .14) { s = -gp.axes[0]; analog = true; } if (b(7) > .1) gas = b(7); if (b(6) > .1) gas = -b(6); drift = drift || b(0) > .5; boost = boost || b(2) > .5 || b(5) > .5; }
  const r = (s === 0 ? 8 : s * I.steer < 0 ? 12 : 4.5) * dt;
  if (analog) s = Math.sign(s) * Math.abs(s) ** soft;           // gentle near the middle
  if (opt.aid < 2 && state === 'race' && me.vf > 3) {       // help: hold the road between key presses, ease off before bends
    const g = me.guide(world), edge = clamp((me.off - 4) / 4, 0, 1), out = s * g < 0;      // edge: 0 on the road, 1 as the wheels leave it
    const [idle, back, keep, pull] = opt.aid ? [.22, .7, .5, .35] : [.75, 1, .25, .6];
    s = !s ? g * lerp(idle, back, edge) : out ? s * lerp(.8, keep, edge) + g * edge * pull : clamp(s * (analog ? 1 : .75) + g * .4, -1, 1);
    if (gas > 0 && !drift) { const [lim] = me.limit(world, touch ? .94 : 1, touch ? .7 : .8); if (me.vf > lim + 3) gas = -.7; else if (me.vf > lim + .5) gas = 0; }
  }
  I.steer = analog ? lerp(I.steer, s, Math.min(1, 10 * dt)) : I.steer + clamp(s - I.steer, -r, r);
  I.gas = gas; I.drift = !!drift; I.boost = !!boost;
}

// ---------- sound
let ac, snd;
function audio() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); const out = ac.createGain(); out.gain.value = opt.mute ? 0 : .5; out.connect(ac.destination);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; const eg = ac.createGain(); eg.gain.value = 0; lp.connect(eg); eg.connect(out);
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square'; for (const o of [o1, o2]) { o.connect(lp); o.start(); }
    const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const hiss = f => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = .6; const g = ac.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(out); s.start(); return g; };
    snd = { out, lp, eg, o1, o2, buf, dirt: hiss(700), jet: hiss(1800) };
  } catch { ac = null; }
}
function beep(f, t = .16, g = .25) { if (!snd) return; const o = ac.createOscillator(), a = ac.createGain(), n = ac.currentTime; o.type = 'square'; o.frequency.value = f; a.gain.setValueAtTime(g, n); a.gain.exponentialRampToValueAtTime(.001, n + t); o.connect(a); a.connect(snd.out); o.start(); o.stop(n + t); }
function thud(v) { if (!snd) return; const o = ac.createOscillator(), a = ac.createGain(), n = ac.currentTime; o.frequency.setValueAtTime(110, n); o.frequency.exponentialRampToValueAtTime(35, n + .2); a.gain.setValueAtTime(Math.min(.9, v), n); a.gain.exponentialRampToValueAtTime(.001, n + .28); o.connect(a); a.connect(snd.out); o.start(); o.stop(n + .3); }
function hum() {
  if (!snd) return; const n = ac.currentTime, on = state === 'race' || state === 'count', v = Math.abs(me.vf), g = v / 8.5, gear = Math.min(4, g | 0), rev = state === 'count' ? (key.up ? .8 : .2) : clamp(g - gear * .82, .15, 1.3), f = 48 + rev * 75 + gear * 7 + (me.air > .2 ? 25 : 0);
  snd.o1.frequency.setTargetAtTime(f, n, .05); snd.o2.frequency.setTargetAtTime(f * .502, n, .05); snd.lp.frequency.setTargetAtTime(350 + rev * 700 + (me.in.gas > 0 ? 500 : 0), n, .06);
  snd.eg.gain.setTargetAtTime(on ? .15 : 0, n, .08); snd.dirt.gain.setTargetAtTime(on && !me.air ? Math.min(.3, v * .004 + Math.abs(me.vl) * .03) : 0, n, .06); snd.jet.gain.setTargetAtTime(on && me.boosting ? .3 : 0, n, .06);
}

// ---------- dust and tyre marks
const PN = 700, PP = new Float32Array(PN * 3), PC = new Float32Array(PN * 4), PS = new Float32Array(PN), PK = new Float32Array(PN), PV = Array.from({ length: PN }, () => ({ l: 0, m: 1, x: 0, y: 0, z: 0, s: 1, a: 0 })); let pn = 0, dust;
function makeDust() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(PP, 3)); g.setAttribute('col', new THREE.BufferAttribute(PC, 4)); g.setAttribute('size', new THREE.BufferAttribute(PS, 1));
  g.setAttribute('kind', new THREE.BufferAttribute(PK, 1)); dust = new THREE.Points(g, pointsMat(false)); dust.frustumCulled = false; fx.add(dust);
  const n = 1100, a = new Float32Array(n * 3).map(Math.random), h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(a, 3)); ambient = new THREE.Points(h, pointsMat(true)); ambient.frustumCulled = false; fx.add(ambient);
}
// kind: 0 lit dust, 1 glowing spark, 2 water drop
function puff(x, y, z, vx, vy, vz, s, a, life, c, kind = 0) { const i = pn = (pn + 1) % PN, p = PV[i]; Object.assign(p, { l: life, m: life, x: vx, y: vy, z: vz, s, a, kind }); PK[i] = kind; PP.set([x, y, z], i * 3); PC.set([c[0], c[1], c[2], 0], i * 4); }
function dustStep(dt) {
  for (let i = 0; i < PN; i++) { const p = PV[i]; if (p.l <= 0) { PS[i] = 0; PC[i * 4 + 3] = 0; continue; } p.l -= dt; const t = 1 - p.l / p.m; PP[i * 3] += p.x * dt; PP[i * 3 + 1] += p.y * dt; PP[i * 3 + 2] += p.z * dt; const d = Math.exp(-2 * dt); p.x *= d; p.z *= d; p.y = p.kind === 2 ? p.y - 13 * dt : p.y * d + .25 * dt; PS[i] = p.s * (p.kind === 2 ? 1 : p.kind ? 1 - t * .6 : .5 + t * 2.4); PC[i * 4 + 3] = p.a * Math.min(1, t * 9) * (1 - t); }
  const A = dust.geometry.attributes; A.position.needsUpdate = A.col.needsUpdate = A.size.needsUpdate = A.kind.needsUpdate = true;
}
function kick(c, dt) {
  const col = world.dustC, v = Math.abs(c.vf) + Math.abs(c.vl) * 2, r = Math.random;
  for (let i = 2; i < 4; i++) { const w = c.w[i], wl = world.water(w.x, w.z); if (w.on && w.g < wl - .02 && v > 3) { for (let n = Math.ceil(dt * (60 + v * 9)); n--;) puff(w.x + (r() - .5) * .6, wl + .1, w.z + (r() - .5) * .6, c.vx * .45 + (r() - .5) * (3 + v * .22), 1.5 + r() * (1.5 + v * .13), c.vz * .45 + (r() - .5) * (3 + v * .22), .05 + r() * .13, .8, .5 + r() * .5, [.55, .6, .62], 2); if (r() < dt * 24) puff(w.x, wl + .4, w.z, c.vx * .4, 1.8, c.vz * .4, 1.1, .3, .6, [.75, .8, .85]); continue; } if (!w.on || v < 4 || r() > dt * (14 + v * .8)) continue; puff(w.x, w.g + .25, w.z, c.vx * .28 + (r() - .5) * 2.5, .8 + r() * 1.6, c.vz * .28 + (r() - .5) * 2.5, .9 + v * .018, clamp(v * .014, .1, .5), .7 + r() * .8, col); }
  if (c.boosting && r() < dt * 70) puff(c.x - Math.sin(c.yaw) * 2.8, c.y + .5, c.z - Math.cos(c.yaw) * 2.8, c.vx * .5, .3, c.vz * .5, .28, .7, .22, [9, 3.2, .6], 1);
}
const TN = 500, TP = new Float32Array(TN * 18); let tn = 0, marks, prev = [null, null];
function makeMarks() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(TP, 3)); marks = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#2a1408', transparent: true, opacity: .34, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); marks.frustumCulled = false; scene.add(marks); }
function mark() {
  for (let i = 0; i < 2; i++) {
    const w = me.w[i + 2]; if (!w.on) { prev[i] = null; continue; } const p = prev[i]; if (p && Math.hypot(w.x - p.x, w.z - p.z) < .7) continue;
    const cx = Math.cos(me.yaw) * .17, cz = -Math.sin(me.yaw) * .17, y = (x, z) => world.height(x, z) + .05, n = { x: w.x, z: w.z, a: [w.x - cx, y(w.x - cx, w.z - cz), w.z - cz], b: [w.x + cx, y(w.x + cx, w.z + cz), w.z + cz] };
    if (p && Math.hypot(w.x - p.x, w.z - p.z) < 4) { TP.set([...p.a, ...p.b, ...n.a, ...n.a, ...p.b, ...n.b], tn * 18); tn = (tn + 1) % TN; marks.geometry.attributes.position.needsUpdate = true; } prev[i] = n;
  }
}

// ---------- race flow
const say = (t, s = 1.6) => { $('toast').textContent = t; $('toast').classList.add('on'); toastT = s; };
const big = (t, s = .9) => { $('big').textContent = t; bigT = s; };
function respawn(c) { const p = c.prog; c.put(world, c.idx, c.player ? 0 : c.lane * .5); c.prog = p; if (c.player) { camYaw = c.yaw; lost = 0; prev = [null, null]; snapCam(); } }
const trimOf = (spec, k) => k === 6 ? '#1d1d20' : spec.trim, SPREAD = [-.012, 0, -.03, -.02, -.045];
function rival(i, lv, key) { const [n, c, t, k] = RIVALS[i], L = LEVELS[lv], b = new Buggy(CARS[k], n, c, t, String([12, 21, 34, 58, 99][i])); b.ai = { ...L, a: L.a + SPREAD[i] }; b.lane = [-3.5, 3, 0, -2, 4.5][i]; b.bot = true; b.key = key; return b; }
function grid(r) {      // r: a shared race, otherwise a race against the computer
  for (const c of cars) scene.remove(c.model.g);
  if (r) cars = r.g.map(e => {
    if (e.p === undefined) return rival(e.a, r.lv, 'a' + e.a);
    const q = net.peers.get(e.p) || {}, spec = CARS[pick(q.c, CARS)], k = pick(q.k, PAINTS), c = new Buggy(spec, e.p === net.id ? '나' : nameOf(q), PAINTS[k][1], trimOf(spec, k), String(r.g.indexOf(e) + 1), e.p === net.id); c.pid = e.p; c.key = 'p' + e.p; if (c.player) me = c; return c;
  });
  else { const s = CARS[opt.car]; me = new Buggy(s, '나', PAINTS[opt.paint][1], trimOf(s, opt.paint), '7', true); cars = [...RIVALS.map((_, i) => rival(i, opt.level, 'a' + i)), me]; }
  cars.forEach((c, i) => { const k = -4 - i * 3; c.put(world, k, i % 2 ? 3.2 : -3.2); c.prog = k; c.lap = 0; c.done = 0; scene.add(c.model.g); c.draw(.016); });
  $('tags').replaceChildren(...cars.filter(c => c.pid && c !== me).map(c => { const e = c.tag = document.createElement('span'); e.textContent = c.name; return e; }));
  for (const k of world.cans) { k.t = 0; k.m.visible = true; } clock = 0; lapAt = 0; bestLap = 0; order = [...cars]; TP.fill(0); marks.geometry.attributes.position.needsUpdate = true; prev = [null, null]; for (const p of PV) p.l = 0; camYaw = me.yaw;
}
function load() { if (world) world.dispose(); world = buildWorld(scene, COURSES[opt.course], pmrem); const wc = world.course; FX.mud.value.copy(v3(lin(wc.rut))); const U = ambient.material.uniforms; U.wind.value.set(...wc.wind); U.sz.value = wc.air[4]; U.col.value.set(...wc.air.slice(0, 3).map((v, i) => v * (world.sunC.getComponent(i) * .4 + .3)), wc.air[3]); SOFT.sunC.value.copy(world.sunC); SOFT.ambC.value.copy(v3(lin(wc.sky[0]))).add(v3(lin(wc.sky[1]))).multiplyScalar(.5); renderer.shadowMap.needsUpdate = true; grid(); drawMapBase(); }
function stage(s) {
  clearKeys(); state = s; count = 3.6; shown = 9; $('menu').hidden = $('panel').hidden = true; home(); $('hud').hidden = false; $('touch').hidden = !touch; document.body.classList.toggle('touching', touch); document.activeElement?.blur(); view = view || 0; snapCam();
  const b = store.get('best2.' + COURSES[opt.course].id, 0); $('best').textContent = b ? '최고 랩 ' + fmt(b) : '';
}
function start() { audio(); if (net && net.code) { hostStart(); return; } store.set('opt', opt); grid(); stage('count'); }
function toMenu() { home(); if (race) { net.set({ out: race.id }); race = null; } state = 'menu'; if (world.course !== COURSES[opt.course]) load(); else grid(); $('menu').hidden = false; $('hud').hidden = $('touch').hidden = $('panel').hidden = true; $('big').textContent = ''; roomUI(); }

// ---------- racing together. The first person in the room is its host; computer drivers run on the first racer's machine.
let net = null, race = null, seen = '', sentAt = 0, multi = false;
const pick = (v, list) => Number.isInteger(v) && v >= 0 && v < list.length ? v : 0, nameOf = q => String(q && q.n || '손님').replace(/\s+/g, ' ').trim().slice(0, 10) || '손님';
const racing = id => net.peers.has(id) && net.peers.get(id).out !== race.id;
const pilot = () => { for (const id of race.ids) if (racing(id)) return id; return net.id; };
const own = c => !race || c === me || c.bot && race.pilot === net.id;
const card = () => ({ n: opt.nick, c: opt.car, k: opt.paint });
function tell() { store.set('opt', opt); if (!net || !net.code) return; net.set(net.lead ? { ...card(), co: opt.course, lv: opt.level, fill: opt.fill } : card()); roomUI(); }
function hostStart() {
  if (!net.lead) return; const ids = [...net.peers.keys()], g = ids.map(p => ({ p })); for (let i = g.length; i-- > 1;) { const j = Math.random() * (i + 1) | 0; [g[i], g[j]] = [g[j], g[i]]; }
  const bots = opt.fill ? Array.from({ length: Math.max(0, 6 - g.length) }, (_, a) => ({ a })) : []; net.set({ race: { id: Math.random().toString(36).slice(2, 9), co: opt.course, lv: opt.level, g: [...bots, ...g], go: 0 } }); sync();
}
function begin(r) {
  seen = r.id; const g = (Array.isArray(r.g) ? r.g : []).filter(e => e && (net.peers.has(e.p) || e.p === undefined && Number.isInteger(e.a) && RIVALS[e.a])).slice(0, 6); if (!g.some(e => e.p === net.id)) { roomUI(); return; }
  race = { id: r.id, co: pick(r.co, COURSES), lv: pick(r.lv, LEVELS), g, ids: g.filter(e => e.p).map(e => e.p).sort((a, b) => a - b), on: false, since: performance.now() }; race.pilot = pilot(); marked();
  opt.course = race.co; opt.level = race.lv; if (world.course !== COURSES[race.co]) load(); grid(race); stage('wait'); say('다른 선수를 기다리는 중', 99); net.set({ ld: r.id }); sync();
}
function sync() {       // runs whenever somebody in the room changes something
  if (!net || !net.code) return; const h = net.peers.get(net.host);
  if (net.lead && net.mine.co === undefined) net.set({ co: opt.course, lv: opt.level, fill: opt.fill });
  if (h.race && h.race.id !== seen) { begin(h.race); return; }
  if (race) {
    race.pilot = pilot(); for (const c of cars) if (c.pid && c !== me && !c.bot && !racing(c.pid)) retire(c);
    if (net.lead && net.mine.race?.id !== race.id) net.set({ race: { id: race.id, co: race.co, lv: race.lv, g: race.g, go: +race.on } });
    if (!race.on && net.lead && (race.ids.every(id => !racing(id) || net.peers.get(id).ld === race.id) || performance.now() - race.since > 15000)) net.set({ race: { ...net.mine.race, go: 1 } });
    if (!race.on && net.peers.get(net.host).race?.go) { race.on = true; toastT = 0; state = 'count'; count = 3.6 - (net.lead ? 0 : Math.min(.6, (net.lat || 0) * 2)); }
  } else if (state === 'menu' && !net.lead) { const co = pick(h.co, COURSES), lv = pick(h.lv, LEVELS); if (lv !== opt.level || co !== opt.course) { const re = co !== opt.course; opt.course = co; opt.level = lv; marked(); if (re) load(); } }
  roomUI(); if (state === 'done' && !$('panel').hidden) results();
}
function retire(c) { c.bot = true; c.ai = LEVELS[race ? race.lv : opt.level]; if (c.tag) c.tag.textContent = c.name += ' (AI)'; say(c.name.replace(' (AI)', '') + ' 선수가 나갔습니다. AI가 이어서 달립니다', 2.5); }
function hear(m) {
  if (!race || m.r !== race.id) return; const lag = (net.lat || 0) + clamp(+m.l || 0, 0, .4), c = cars.find(c => c.pid === m.id); if (c && !own(c) && !c.bot) c.unpack(m.s, lag);
  if (m.id === race.pilot && m.a && typeof m.a === 'object') for (const c of cars) if (c.bot && !own(c) && m.a[c.key]) c.unpack(m.a[c.key], lag);
}
function report(now) {
  if (!race || !race.on || now - sentAt < 55) return; sentAt = now; const a = {}; if (race.pilot === net.id) for (const c of cars) if (c.bot) a[c.key] = c.pack();
  net.send({ t: 's', r: race.id, s: me.pack(), a, l: net.lat || 0 });
}
setInterval(() => { if (net && net.code) net.echo(); if (race && !race.on) sync(); if (race && state === 'done' && !$('panel').hidden) results(); }, 1000);
// a hidden tab gets no frames, so the race is carried on in coarse steps for the others' sake
let hidAt = 0; setInterval(() => { const n = performance.now(); if (document.hidden && race && race.on) { const T = Math.min(1.5, (n - (hidAt || n)) / 1000); for (let i = 0; i < T * 60; i++) tick(1 / 60); report(n); hidAt = n; } else hidAt = 0; }, 250);
function openNet() {
  return net = net || new Net({ room(first) { if (first) { seen = ''; joinSay(''); history.replaceState(null, '', '?room=' + net.code); if (net.lead) tell(); const h = net.peers.get(net.host); if (h.race) { const live = h.race.g?.some?.(e => net.peers.has(e.p) && net.peers.get(e.p).out !== h.race.id); seen = h.race.id; if (live && net.host !== net.id) joinSay('경주가 진행 중입니다. 다음 경주부터 함께 달립니다.'); } } sync(); roomUI(); }, left(id) { const c = race && cars.find(c => c.pid === id && !c.bot); if (c) retire(c); }, state: hear,
    refused(w) { joinSay({ none: '그런 방이 없습니다. 코드를 다시 확인해 주세요.', full: '방이 가득 찼습니다(최대 6명).', busy: '지금은 방을 더 만들 수 없습니다. 잠시 뒤에 다시 해 주세요.' }[w] || '참가하지 못했습니다.'); roomUI(); },
    lost() { if (race) { for (const c of cars) if (c.pid && c !== me && !c.bot) retire(c); for (const c of cars) c.net = null; race = null; if (state === 'wait') toMenu(); } joinSay('연결이 끊겼습니다. 다시 참가해 주세요.'); say('연결이 끊겼습니다. AI와 계속 달립니다', 3); roomUI(); } });
}
async function join(o) {
  audio(); opt.nick = nameOf({ n: $('nick').value }); $('nick').value = opt.nick; store.set('opt', opt); joinSay('서버에 연결하는 중입니다. 서버가 쉬고 있었다면 1분쯤 걸립니다.'); for (const b of $('joinBox').querySelectorAll('button')) b.disabled = true;
  try { await openNet().join(o, card()); } catch { joinSay('서버에 연결하지 못했습니다. 잠시 뒤에 다시 해 주세요.'); } for (const b of $('joinBox').querySelectorAll('button')) b.disabled = false;
}
const joinSay = t => { $('joinSay').textContent = t; $('joinSay').hidden = !t; };
function roomUI() {
  const on = multi && Net.here, inn = on && net && !!net.code, lead = inn && net.lead; $('mode0').setAttribute('aria-pressed', !multi); $('mode1').setAttribute('aria-pressed', multi);
  $('multi').hidden = !multi; $('away').hidden = !multi || Net.here; $('joinBox').hidden = !on || inn; $('roomBox').hidden = !inn; $('setup').classList.toggle('guest', !!inn && !lead);
  $('go').disabled = multi && !lead; $('go').textContent = !multi ? '출발하기' : !inn ? '먼저 방에 참가하세요' : lead ? '모두 출발하기' : '방장을 기다리는 중'; $('go').classList.toggle('long', multi);
  for (const id of ['courses', 'levels']) for (const b of $(id).children) b.disabled = !!inn && !lead;
  if (!inn) return; $('roomCode').textContent = net.code; $('fillRow').hidden = !lead; $('fill').checked = !!opt.fill;
  $('who').replaceChildren(...[...net.peers].sort((a, b) => a[0] - b[0]).map(([id, q]) => { const li = document.createElement('li'), i = document.createElement('i'), b = document.createElement('b'), s = document.createElement('span'); i.style.background = PAINTS[pick(q.k, PAINTS)][1]; b.textContent = nameOf(q) + (id === net.id ? ' (나)' : ''); s.textContent = (id === net.host ? '방장, ' : '') + CARS[pick(q.c, CARS)].name; li.append(i, b, s); return li; }));
}
function marked() { for (const [id, k] of [['courses', 'course'], ['levels', 'level'], ['cars', 'car'], ['paints', 'paint']]) [...$(id).children].forEach((b, i) => b.setAttribute('aria-pressed', opt[k] === i)); }
function setMode(m) { if (multi && !m && net && net.code) { net.leave(); history.replaceState(null, '', location.pathname); } multi = m; joinSay(''); roomUI(); }

let held;
function pause(auto) {
  if (state !== 'race' && state !== 'count' && state !== 'wait') return; if (race && auto) return; if (!race) { held = state; state = 'pause'; }
  $('ptitle').textContent = race ? '메뉴' : '일시정지'; $('rank').replaceChildren(); $('pnote').textContent = race ? '함께 달리는 중이라 경주는 멈추지 않습니다.' : COURSES[opt.course].name + ', ' + Math.min(LAPS, me.lap + 1) + '번째 바퀴'; $('pGo').textContent = '계속하기'; $('pGo').hidden = false; $('pRe').hidden = !!race; $('pMenu').textContent = race ? '대기실로' : '코스 선택으로'; $('pnote').after($('driving')); $('panel').hidden = false; $('pGo').focus();
}
function resume() { if (state === 'pause') state = held; else if (state === 'done') return; $('panel').hidden = true; home(); clearKeys(); document.activeElement?.blur(); }
function home() { $('gfx').parentNode.before($('driving')); }
let record = '';
function results() {
  const M = world.track.M, place = order.indexOf(me) + 1, live = !!race, rows = order.map(c => ({ c, t: c.done || (live ? 0 : clock * LAPS * M / Math.max(c.prog, 1)) })); if (!live) rows.sort((a, b) => a.t - b.t);
  $('ptitle').textContent = place === 1 ? '우승!' : place + '위로 완주'; $('rank').replaceChildren(...rows.map((r, i) => { const li = document.createElement('li'); li.className = r.c === me ? 'me' : ''; for (const [t, x] of [['b', i + 1], ['span', r.c.name], ['span', r.t ? fmt(r.t) : '주행 중']]) { const e = document.createElement(t); e.textContent = x; li.append(e); } return li; }));
  const lead = !live || net.lead; $('pnote').textContent = record + (live ? lead ? '' : '. 방장이 다시 시작하면 함께 출발합니다.' : rows.some(r => !r.c.done) ? '. 아직 달리는 상대는 예상 기록입니다.' : ''); $('pRe').hidden = !lead; $('pMenu').textContent = live ? '대기실로' : '코스 선택으로';
}
function finish() {
  state = 'done'; big('', 0); clearKeys(); $('panel').hidden = true; beep(660, .15); setTimeout(() => beep(880, .4), 160);
  const id = COURSES[opt.course].id, old = store.get('best2.' + id, 0), rec = !old || bestLap < old; if (rec) store.set('best2.' + id, bestLap); record = '가장 빠른 랩 ' + fmt(bestLap) + (rec ? ' (이 코스 새 기록)' : ', 최고 기록 ' + fmt(old));
  setTimeout(() => { if (state !== 'done') return; results(); $('pGo').hidden = true; $('touch').hidden = $('hud').hidden = true; $('panel').hidden = false; ($('pRe').hidden ? $('pMenu') : $('pRe')).focus(); }, 1700);
}

function step(dt) { // one physics step
  const M = world.track.M;
  for (const c of cars) if (own(c)) c.net = null; else if (!c.net) { c.unpack(c.pack()); c.net.vx = c.net.vy = c.net.vz = 0; }
  if (state === 'count' || state === 'wait') { if (state === 'count') count -= dt; for (const c of cars) { if (c.net) { c.follow(world, dt); continue; } const g = c.in; g.gas = g.steer = 0; g.boost = g.drift = false; c.step(world, dt); } return; }
  if (!clock && touch && opt.ctl === TILT && performance.now() - tiltAt > 1500) noTilt();
  clock += dt;
  for (const c of cars) {
    if (c === me) { if (state === 'done') me.think(world, cars, clock, dt); else drive(dt); }
    else if (!c.net) c.think(world, cars, clock, dt);
    if (c.net) c.follow(world, dt); else c.step(world, dt);
    if (c === me && state === 'race') {      // wedged against a rock or far from the road: put back on it
      const far = me.off > (opt.aid < 2 ? 18 : 40), jam = me.in.gas && !me.air && Math.hypot(me.vx, me.vz) < 1.6; lost = far || jam ? lost + dt : Math.max(0, lost - dt * 3);
      if (lost > .5) say('코스로 되돌립니다', .3); if (lost > 2 || (world.course.sea !== undefined && me.y < world.course.sea + .2)) respawn(me);
    }
    if (c !== me && !c.net && (world.course.sea !== undefined && c.y < world.course.sea + .2 || c.stuck > 2.5 || c.off > 32)) { respawn(c); c.stuck = 0; }
    const lap = Math.floor(c.prog / M);
    if (lap > c.lap) { c.lap = lap; if (c === me && state === 'race') { const t = clock - lapAt; lapAt = clock; if (!bestLap || t < bestLap) bestLap = t; if (lap < LAPS) { say((lap === LAPS - 1 ? '마지막 바퀴, ' : '랩 ') + fmt(t), 2.4); beep(740, .2); } }
      if (lap >= LAPS && !c.done && !c.net) { c.done = clock; if (c === me && state === 'race') { rank(); finish(); } } }
    for (const k of world.cans) if (k.t <= 0 && (k.x - c.x) ** 2 + (k.z - c.z) ** 2 < 4 && Math.abs(c.y - k.m.position.y) < 2) { k.t = 5; k.m.visible = false; c.nitro = Math.min(100, c.nitro + 30); if (c === me) beep(980, .12, .15); }
  }
  hitCars(cars);
  for (const k of world.cans) if (k.t > 0 && (k.t -= dt) <= 0) k.m.visible = true;
  rank();
}
const rank = () => order.sort((a, b) => (a.done || 1e9) - (b.done || 1e9) || b.prog - a.prog);

// ---------- camera
function snapCam() { if (post) post.cut = true; camYaw = me.yaw; const y = me.yaw; camP.set(me.x - Math.sin(y) * 7, me.y + 3, me.z - Math.cos(y) * 7); }
function camera(dt) {
  if (state === 'menu') {
    orbit += calm ? 0 : dt * .16; const wide = innerWidth > 640, r = wide ? clamp(7.2 * 600 / (innerWidth - 468) * innerHeight / 680, 7.2, 13) : 13.5; cam.fov = 45;
    camP.set(me.x + Math.sin(orbit) * r, 0, me.z + Math.cos(orbit) * r); camP.y = Math.max(me.y + 1.7, world.height(camP.x, camP.z) + .8); cam.position.copy(camP); cam.lookAt(me.x, me.y + .35, me.z);
    wide ? cam.setViewOffset(innerWidth, innerHeight, -234, 0, innerWidth, innerHeight) : cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .33, innerWidth, innerHeight); return;
  }
  if (cam.view?.enabled) cam.clearViewOffset();
  const v = Math.hypot(me.vx, me.vz), fw = v > 4 && me.vf > 0 ? Math.atan2(me.vx, me.vz) : me.yaw; let d = me.yaw + Math.atan2(Math.sin(fw - me.yaw), Math.cos(fw - me.yaw)) * .45 - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw += d * (1 - Math.exp(-6.5 * dt));
  shake *= Math.exp(-7 * dt); const sh = calm ? 0 : shake + (me.boosting ? .035 : 0), r = () => (Math.random() - .5) * sh, s = Math.sin(camYaw), c = Math.cos(camYaw);
  cam.fov = lerp(cam.fov, 62 + Math.max(0, 1 - cam.aspect) * 30 + Math.min(v, 42) * .5 + (me.boosting && !calm ? 7 : 0), 1 - Math.exp(-5 * dt));
  if (view === 2) { const y = me.yaw; cam.position.set(me.x + Math.sin(y) * .55, me.y + 1.15, me.z + Math.cos(y) * .55); cam.rotation.set(me.pitch * .7 - .06, y + Math.PI, -me.roll * .6, 'YXZ'); cam.position.y += r(); return; }
  const D = view ? 9.6 : 6.6, hgt = view ? 4.3 : 2.7, tx = me.x - s * D, tz = me.z - c * D;
  camP.x = tx; camP.z = tz; camP.y = lerp(camP.y, me.y + hgt - clamp(me.vy, -9, 9) * .06, 1 - Math.exp(-9 * dt)); camP.y = Math.max(camP.y, world.height(tx, tz) + 1.1);
  cam.position.set(camP.x + r(), camP.y + r(), camP.z + r()); look.set(me.x + s * 5, me.y + 1, me.z + c * 5); cam.lookAt(look);
}

// ---------- HUD
let mapBase; const mc = $('map').getContext('2d'), mp = v => 150 + v * .42;
function drawMapBase() { mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = 300; const g = mapBase.getContext('2d'), S = world.track.S; g.lineJoin = 'round'; for (const [w, c] of [[17, '#111111'], [10, '#ffffff']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); S.forEach(s => g.lineTo(mp(-s.x), mp(-s.z))); g.closePath(); g.stroke(); } g.fillStyle = '#111111'; g.fillRect(mp(-S[0].x) - 3, mp(-S[0].z) - 10, 6, 20); }
const setT = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
function hud(dt) {
  if ((toastT -= dt) <= 0) $('toast').classList.remove('on');
  if (bigT > 0 && (bigT -= dt) <= 0) $('big').textContent = '';
  setT('pos', String(order.indexOf(me) + 1)); setT('of', '/ ' + cars.length + '위'); setT('lap', Math.min(LAPS, Math.max(1, me.lap + 1)) + ' / ' + LAPS + ' 바퀴'); setT('time', fmt(clock)); setT('kmh', String(Math.round(Math.abs(me.vf) * 3.6)));
  $('nitro').firstElementChild.style.transform = `scaleX(${me.nitro / 100})`; $('nitro').classList.toggle('on', me.boosting);
  mc.clearRect(0, 0, 300, 300); mc.drawImage(mapBase, 0, 0); for (const c of cars) { mc.beginPath(); mc.arc(mp(-c.x), mp(-c.z), c === me ? 12 : c.pid ? 10 : 8, 0, 7); mc.fillStyle = c === me ? '#000000' : c.pid ? '#ffffff' : '#8c8c8c'; mc.fill(); mc.lineWidth = c === me ? 6 : 3; mc.strokeStyle = c === me ? '#ffffff' : '#000000'; mc.stroke(); }
}
function events(dt) {
  for (const c of cars) {
    kick(c, dt);
    if (c.landed) { if (c === me) { shake = Math.min(.5, c.thump * .035); thud(c.thump * .06); if (c.landed > .75) say('점프 ' + c.landed.toFixed(1) + '초, 부스트 충전'); } for (let i = 0; i < 10; i++) puff(c.x, c.y - .4, c.z, c.vx * .4 + (Math.random() - .5) * 8, 1 + Math.random() * 2, c.vz * .4 + (Math.random() - .5) * 8, 1.3, .45, 1, world.dustC); c.landed = 0; }
    if (c.hit > 4) for (let i = 0; i < 14; i++) puff(c.x + (Math.random() - .5), c.y + .3, c.z + (Math.random() - .5), c.vx * .5 + (Math.random() - .5) * 11, Math.random() * 5, c.vz * .5 + (Math.random() - .5) * 11, .1, 1, .35, [14, 6, 1.4], 1);
    if (c.hit > 3 && c === me) { shake = Math.min(.5, c.hit * .03); thud(c.hit * .05); } c.hit = 0;
  }
  if (state !== 'race') return; mark();
  const s = world.track.S[me.idx]; wrong = Math.sin(me.yaw) * s.tx + Math.cos(me.yaw) * s.tz < -.4 && me.vf > 4 ? wrong + dt : 0; if (wrong > 1) say('반대 방향입니다', .4);

}

let lastT = 0, shown = 9, slow = 0;
function tick(dt) {
  const n = Math.ceil(dt * 100); for (let i = 0; i < n; i++) step(dt / n);
  if (state === 'count') { const k = Math.ceil(count - .6); if (k !== shown && k > 0 && k < 4) { big(String(k), 1.2); beep(440); } shown = k; if (count <= .6) { state = 'race'; shown = 9; big('출발!', .9); beep(880, .5); } }
}
const tagV = new THREE.Vector3();
function tags() { for (const c of cars) if (c.tag) { tagV.set(c.x, c.y + 1.9, c.z).project(cam); const d = Math.hypot(c.x - cam.position.x, c.z - cam.position.z), on = tagV.z < 1 && d < 140 && state !== 'menu'; c.tag.style.opacity = on ? 1 : 0; if (on) c.tag.style.transform = `translate(${(tagV.x * .5 + .5) * innerWidth}px,${(.5 - tagV.y * .5) * innerHeight}px) translate(-50%,-100%) scale(${clamp(16 / d, .7, 1)})`; } }
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - lastT) / 1000, dt = clamp(raw, .001, .1); lastT = t;
  if (state === 'pause') return;
  if (state !== 'menu') { tick(race ? clamp(raw, .001, .6) : dt); report(t); events(dt); hud(dt); }
  hum();
  for (const c of cars) c.draw(dt, c !== me && (FX.tier === TIERS[0] || Math.hypot(c.x - cam.position.x, c.z - cam.position.z) > (touch ? 14 : 30))); dustStep(dt); camera(dt); cam.updateProjectionMatrix(); tags(); render(t, dt);
  // drop resolution on slow machines
  slow = raw > .03 && raw < .2 ? slow + 1 : Math.max(0, slow - 1); if (slow > 70 && !frozen && (quality > .5 || FX.tier !== TIERS[0])) { const k = TIERS.indexOf(FX.tier); if (k && quality < 1) { FX.tier = TIERS[k - 1]; quality = 1; ambient.geometry.setDrawRange(0, FX.tier.amb); } else quality -= .25; slow = 0; resize(); render(t, dt); }
}
function render(t, dt) {
  TIME.value = t / 1000 % 3600; SOFT.sunV.value.copy(world.sun).transformDirection(cam.matrixWorldInverse);
  world.lod(cam.position, FX.tier === TIERS[0] ? 35 : touch ? 55 : 95); for (const k of world.cans) k.m.rotation.y = t * .002;
  const L = world.dir, f = state === 'menu' ? 0 : 18, x = Math.round(me.x + Math.sin(camYaw) * f), z = Math.round(me.z + Math.cos(camYaw) * f); L.target.position.set(x, me.y, z); L.position.copy(world.sun).multiplyScalar(130).add(L.target.position); world.sky.position.copy(cam.position);
  if (post) { post.render(scene, fx, cam, world, dt, [marks, ...world.waters]); return; }
  renderer.autoClear = true; renderer.render(scene, cam); renderer.autoClear = false; renderer.render(fx, cam);
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? Math.min(1.25, FX.tier.scale) : FX.tier.scale) * quality); renderer.setSize(w, h, false); cam.aspect = w / h; { const e = renderer.domElement; if (post) post.size(e.width, e.height); SOFT.k.value = e.height * (post ? .4 : .8); } cam.updateProjectionMatrix(); }

// ---------- menu
function picks(id, items, k, html, after) { $(id).innerHTML = items.map((o, i) => `<button type="button" id="${id}${i}" aria-pressed="${opt[k] === i}">${html(o)}</button>`).join(''); [...$(id).children].forEach((b, i) => b.onclick = () => { if (opt[k] === i) return; opt[k] = i; store.set('opt', opt); [...$(id).children].forEach((x, j) => x.setAttribute('aria-pressed', j === i)); after && after(); }); }
function boot() {
  try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch { $('load').textContent = '이 브라우저에서 3D 그래픽(WebGL)을 켤 수 없어 게임을 실행하지 못합니다.'; return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; scene = new THREE.Scene(); fx = new THREE.Scene();
  const gl = renderer.getContext(); FX.hdr = renderer.capabilities.isWebGL2 && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  if (opt.gfx < 0 || opt.gfx > 2) opt.gfx = touch ? 1 : 2; FX.tier = TIERS[opt.gfx | 0]; pmrem = new THREE.PMREMGenerator(renderer);
  if (FX.hdr) { post = new Post(renderer); post.blurOn = !calm; } else { renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .7; }
  cam = new THREE.PerspectiveCamera(60, 1, .2, 3200);
  for (const [k, l] of [['course', COURSES], ['car', CARS], ['level', LEVELS], ['paint', PAINTS], ['aid', [0, 1, 2]], ['ctl', [0, 1, 2]]]) opt[k] = pick(opt[k], l);
  makeDust(); makeMarks(); ambient.geometry.setDrawRange(0, FX.tier.amb); resize(); addEventListener('resize', resize); load();
  picks('courses', COURSES, 'course', o => `${o.name}<small>${o.note}</small>`, () => { load(); tell(); });
  picks('cars', CARS, 'car', o => `${o.name}<span class="stat">${['속도', '가속', '접지'].map((n, i) => `${n}<i style="width:${o.stat[i] * 20}%"></i>`).join('')}</span>`, () => { grid(); tell(); });
  picks('paints', PAINTS, 'paint', o => `<i style="background:${o[1]}"></i>`, () => { grid(); tell(); }); PAINTS.forEach((p, i) => { $('paints' + i).title = p[0]; $('paints' + i).setAttribute('aria-label', p[0]); });
  picks('levels', LEVELS, 'level', o => o.name, () => { grid(); tell(); });
  picks('ctl', [['화살표', '좌우 버튼'], ['기울이기', '휴대폰을 핸들처럼'], ['밀기', '엄지로 좌우']], 'ctl', o => `${o[0]}<small>${o[1]}</small>`, control); control();
  picks('aid', ['많이', '조금', '끄기'], 'aid', o => o);
  picks('gfx', TIERS, 'gfx', o => o.name, () => { FX.tier = TIERS[opt.gfx]; quality = 1; slow = 0; ambient.geometry.setDrawRange(0, FX.tier.amb); resize(); load(); });
  $('load').hidden = true; $('setup').hidden = false; $('go').onclick = $('pRe').onclick = start; $('pGo').onclick = resume; $('pMenu').onclick = toMenu; $('bPause').onclick = () => pause();
  const mute = () => setT('bMute', opt.mute ? '소리 켜기' : '소리 끄기'); mute(); $('bMute').onclick = e => { opt.mute = !opt.mute; store.set('opt', opt); if (snd) snd.out.gain.value = opt.mute ? 0 : .5; mute(); e.currentTarget.blur(); };
  $('mode0').onclick = () => setMode(false); $('mode1').onclick = () => setMode(true); $('nick').value = opt.nick; if (ONLINE) { $('online').href = ONLINE; $('online').textContent = ONLINE.replace('https://', ''); } else $('away').textContent = '함께 달리기는 게임 서버를 준비하는 중입니다. 준비되면 이곳에 주소가 나옵니다.';
  $('quick').onclick = () => join({ quick: 1 }); $('make').onclick = () => join({ make: 1, hidden: 1 }); $('enter').onsubmit = e => { e.preventDefault(); $('code').value.trim() ? join({ room: $('code').value.trim() }) : $('code').focus(); };
  $('leave').onclick = () => { net.leave(); history.replaceState(null, '', location.pathname); roomUI(); }; $('fill').onchange = e => { opt.fill = e.target.checked; tell(); };
  $('invite').onclick = async e => { const b = e.currentTarget, u = location.origin + location.pathname + '?room=' + net.code; try { if (touch && navigator.share) await navigator.share({ title: '버기 흙먼지 랠리', url: u }); else { await navigator.clipboard.writeText(u); b.textContent = '복사했습니다'; setTimeout(() => b.textContent = '초대 링크', 1600); } } catch {} };
  const code = new URLSearchParams(location.search).get('room'); if (code) { setMode(true); $('code').value = code.slice(0, 4).toUpperCase(); joinSay('초대받은 방입니다. 이름을 확인하고 참가를 누르세요.'); } else roomUI();
  keysText(); $('mFull').onclick = full; $('bFull').onclick = e => { full(); e.currentTarget.blur(); };
  requestAnimationFrame(frame);
  // small handle for testing: run the race ahead without drawing
  window.buggy = { freeze() { frozen = true; }, get gl() { return renderer; }, get post() { return post; }, get cam() { return cam; }, setCam(f) { camera = f; }, get cars() { return cars; }, get me() { return me; }, get world() { return world; }, get state() { return state; }, get clock() { return clock; }, get net() { return net; }, get race() { return race; }, tick, report, auto(v) { autopilot = v; }, run(s) { for (let i = 0; i < s * 90; i++) { step(1 / 90); if (state === 'count' && count <= .6) state = 'race'; } snapCam(); } };
}
if (window.THREE) Promise.race([document.fonts ? document.fonts.load('70px "Black Han Sans"', '흙먼지 랠리 출발7') : 0, new Promise(r => setTimeout(r, 1500))]).catch(() => {}).then(boot);
else $('load').textContent = '3D 라이브러리를 불러오지 못했습니다. 새로고침해 주세요.';
}
