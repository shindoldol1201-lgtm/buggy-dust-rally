// The buggy: model and driving physics.
const CARS = [
  { id: 'fox', name: '모래여우', body: 'body', trim: '#ffffff', top: 33, acc: 9.5, grip: 7.6, stat: [4, 4, 4], pipe: [.30, .64, -2.09], plates: [[0, .235, -2.151, 0, Math.PI, .62], [0, 1.277, -.47, -Math.PI / 2, 0, .8], [0, .268, 1.56, -Math.PI / 2 + .28, 0, .44]] },
  { id: 'rhino', name: '코뿔소', body: 'bodyR', trim: '#e8e4da', top: 33.6, acc: 8.6, grip: 7, stat: [5, 3, 3], pipe: [.44, 1.15, -1.06, 1], plates: [[0, .47, -2.092, 0, Math.PI, .5], [.32, .612, .98, -Math.PI / 2, 0, .42]] },
  { id: 'hopper', name: '메뚜기', body: 'bodyH', trim: '#f2f2f2', top: 32.6, acc: 12, grip: 8.2, stat: [3, 5, 5], pipe: [.27, .45, -2.18], plates: [[0, .10, -2.112, 0, Math.PI, .5], [0, 1.352, -.26, -Math.PI / 2, 0, .9]] },
  { id: 'scorpion', name: '전갈', body: 'bodyS', trim: '#ffffff', top: 33.4, acc: 9.6, grip: 7.2, stat: [4.5, 4, 3.5], pipe: [.22, .335, -2.13], plates: [[0, .43, -2.043, 0, Math.PI, .36], [0, .425, 1.42, -Math.PI / 2 + .30, 0, .5]] }
];
const PAINTS = [['주황', '#ff7a00'], ['노랑', '#f5c400'], ['빨강', '#c81e1e'], ['초록', '#5f9e22'], ['청록', '#1f7f9e'], ['보라', '#5b3fa0'], ['하양', '#e9e8e2'], ['검정', '#1d1d20']];
const RIVALS = [['모래바람', '#d9263a', '#ffffff', 1], ['번개', '#ffd21f', '#1b1512', 2], ['굴착기', '#5b3fa0', '#ffd21f', 3], ['돌풍', '#f2f2ee', '#c81e1e', 0], ['먼지왕', '#2a2a2e', '#ff7a00', 1]];
// Rivals drive the same cars under the same physics as the player. Levels differ only in how well they drive:
// a = share of the possible cornering speed they dare, brake = how late they brake, line = how closely they follow the racing line,
// wob = steering slips in metres, boost = when they spend boost, pass = overtaking and defending.
const LEVELS = [
  { name: '초급', a: .78, brake: .5, line: .35, wob: 1.3, boost: 0, pass: 0 },
  { name: '중급', a: .88, brake: .7, line: .75, wob: .7, boost: .5, pass: .5 },
  { name: '고급', a: .95, brake: .9, line: 1, wob: .3, boost: .8, pass: .9 },
  { name: '전설', a: 1, brake: 1, line: 1, wob: .08, boost: 1, pass: 1 }
], PRO = LEVELS[3];
const WX = .98, WZ = 1.45, WR = .5, H0 = .95, GRAV = 17;

// ---- model built in Blender (blender/build_buggy.py -> buggy-model.js)
const LOOK = { frame: ['#26241f', .7, .4], plastic: ['#1d1c1b', 0, .65], rubber: ['#24211f', 0, .94], chrome: ['#dcd9d4', 1, .16], alu: ['#a9a5a0', .95, .36], lens: ['#fff6df', .1, .06], tail: ['#ff1a0a', 0, .2], suit: ['#e4e0d9', 0, .85], visor: ['#0c0c10', .5, .06], seat: ['#2a2826', 0, .8], red: ['#d92a12', .1, .4], rim: ['#33312f', .8, .38] };
const partGeo = (name, paint, trim) => modelGeo(BUGGY_MODEL, name, m => m === 'paint' ? [paint, .12, .26] : m === 'trim' ? [trim, .05, .3] : [...LOOK[m], m === 'lens' ? 2.6 : m === 'tail' ? 3.5 : 1]);

function makeBuggy(spec, color, trim, num) {
  const g = new THREE.Group(), body = new THREE.Group(), paint = std({ det: 'scuff', scale: .9, bump: .22, still: 1, mud: 1 }), rough = std({ det: 'gravel', scale: 2.2, bump: .3, still: 1, mud: 2 });
  const lod = (name, m) => { const h = new THREE.Group(); for (const s of ['', 'Lo']) { const q = new THREE.Mesh(partGeo(name + s, color, trim), m); q.castShadow = q.receiveShadow = true; h.add(q); } h.children[1].visible = false; return h; };
  const shell = lod(spec.body, paint); body.add(shell); g.add(body);
  const nt = canvasTex(128, 96, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = '#111'; c.font = '78px "Black Han Sans",Impact,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(num, w / 2, h / 2 + 5); });
  const nm = plain({ p: { map: nt } }, 1);
  for (const [x, y, z, rx, ry, s] of spec.plates) { const q = new THREE.Mesh(new THREE.PlaneGeometry(.52 * s, .39 * s), nm); q.position.set(x, y, z); q.rotation.set(rx, ry, 0); if (y > 1 && z < 0) q.rotation.z = Math.PI; body.add(q); }
  const wheels = [], arms = [], w0 = lod('wheel', rough), aG = partGeo('arm', color, trim), cG = partGeo('coil', color, trim);
  for (let i = 0; i < 4; i++) { const h = new THREE.Group(), w = i ? w0.clone() : w0; h.add(w); body.add(h); wheels.push({ h, w }); const a = new THREE.Mesh(aG, paint), s = new THREE.Mesh(cG, paint); a.castShadow = true; body.add(a, s); arms.push([a, s]); }
  const flame = new THREE.Group(); for (const s of [-1, 1]) for (const [r, l, c] of [[.08, 1, '#ff7a1a'], [.045, .65, '#fff3b0']]) { const f = new THREE.Mesh(new THREE.ConeGeometry(r, l, 10), plain({ basic: 1, p: { color: lin(c).multiplyScalar(7), fog: false } }, 1)); const [px, py, pz, up] = spec.pipe; if (up) f.position.set(s * px, py + l * .35, pz); else { f.position.set(s * px, py, pz - l / 2); f.rotation.x = -Math.PI / 2; } if (up) f.scale.setScalar(.7); flame.add(f); } flame.visible = false; body.add(flame);
  const lods = [shell, ...wheels.map(w => w.w)], far = v => { if (far.v === v) return; far.v = v; for (const l of lods) { l.children[0].visible = !v; l.children[1].visible = v; } for (const [a, s] of arms) s.visible = !v; };
  return { g, body, wheels, arms, flame, far };
}

const link = (m, x0, y0, z0, x1, y1, z1) => { m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.rotation.set(0, 0, Math.atan2(y1 - y0, x1 - x0)); m.scale.set(Math.hypot(x1 - x0, y1 - y0), 1, 1); };

const LAT = 31, BRAKE = 17;      // sideways hold and brakes, m/s² (a little kinder than real dirt)
const maxTurn = (v, grip) => Math.min(v * .23, LAT * lerp(1, grip, .6) / Math.max(v, 1));   // fastest yaw rate the tyres allow

class Buggy {
  constructor(spec, name, color, trim, num, player) {
    Object.assign(this, { spec, name, color, player, model: makeBuggy(spec, color, trim, num) });
    this.in = { gas: 0, steer: 0, drift: false, boost: false }; this.nitro = 40; this.lane = 0; this.seed = name.length * 1.7 + num * .37;
    this.w = [0, 1, 2, 3].map(i => ({ lx: i % 2 ? -WX : WX, lz: i < 2 ? WZ : -WZ, c: .25, pc: .25, on: true, spin: 0, x: 0, z: 0, g: 0 }));
  }
  put(world, i, off) {
    const { S, M } = world.track, k = ((i % M) + M) % M, s = S[k];
    this.x = s.x + s.tz * off; this.z = s.z - s.tx * off; this.y = world.height(this.x, this.z) + H0 - .25; this.yaw = Math.atan2(s.tx, s.tz);
    this.vx = this.vy = this.vz = this.yawR = this.pitch = this.pitchV = this.roll = this.rollV = this.steer = 0; this.idx = k; this.air = 0; this.stuck = 0; this.hit = 0; this.boosting = false; this.vf = this.vl = 0; this.off = Math.abs(off);
    for (const w of this.w) { w.c = w.pc = .25; }
  }
  step(world, dt) {
    const I = this.in, sp = this.spec, c = world.course, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let F = 0, tp = 0, tr = 0, n = 0;
    for (const w of this.w) {
      w.x = this.x + cy * w.lx + sy * w.lz; w.z = this.z - sy * w.lx + cy * w.lz; w.g = world.height(w.x, w.z);
      const hy = this.y + Math.sin(this.pitch) * w.lz + Math.sin(this.roll) * w.lx;
      w.pc = w.c; w.c = w.g + H0 - hy; w.on = w.c > 0;
      if (w.on) {
        const rate = clamp((w.c - Math.max(w.pc, 0)) / dt, -14, 14), over = Math.max(0, w.c - .52);
        const f = clamp(17 * w.c + 1.9 * rate + over * 90, 0, 48); F += f; tp += f * w.lz; tr += f * w.lx; n++;
      }
    }
    const q = n / 4, was = this.air;
    this.vy += (F - GRAV) * dt; this.pitchV += tp / 3 * dt; this.rollV += tr / 1.5 * dt;
    let vf = this.vx * sy + this.vz * cy, vl = this.vx * cy - this.vz * sy; const av = Math.abs(vf);
    const rough = smooth(ROAD - .5, ROAD + 4, world.dist(this.x, this.z)); this.rough = rough;
    this.boosting = I.boost && this.nitro > 0 && I.gas > 0;
    if (this.boosting) this.nitro = Math.max(0, this.nitro - 26 * dt);
    const top = sp.top * (this.boosting ? 1.2 : 1), A = sp.acc * (this.boosting ? 1.8 : 1);
    if (q) {
      let a = 0;
      if (I.gas > 0) a = vf < 0 ? BRAKE : A * I.gas * Math.max(-.5, 1 - (vf / top) ** 2);
      else if (I.gas < 0) a = vf > 1 ? -BRAKE : -8 * Math.max(0, 1 + vf / 11);
      else a = -vf * .35;
      if (av > top) a -= Math.sign(vf) * (av - top) * .9;      // downhill or after a boost: the engine and the air hold it back
      const [w0, w1, w2, w3] = this.w, sf = (w0.g + w1.g - w2.g - w3.g) / (4 * WZ), sl = (w0.g + w2.g - w1.g - w3.g) / (4 * WX);
      a -= clamp(sf, -1, 1) * GRAV * .62; a -= vf * rough * .3; if (I.drift) a -= Math.sign(vf) * Math.min(av, 5);
      vf += a * q * dt; vl -= clamp(sl, -1, 1) * GRAV * .35 * q * dt;
      this.pitchV += clamp(a, -25, 20) * .09 * dt; this.rollV += clamp(this.yawR * vf, -30, 30) * .1 * dt;
      const grip = (I.drift ? 1.5 : sp.grip * 1.4) * c.grip * lerp(1, .72, rough), k = Math.exp(-grip * q * dt), old = Math.abs(vl); vl *= k;
      vf = Math.sign(vf) * Math.min(Math.hypot(vf, old) - (old - Math.abs(vl)) * .12, Math.abs(vf) + (old - Math.abs(vl)) * .6);   // sliding keeps some pace, and never adds any
      const turn = I.steer * maxTurn(av, c.grip) * (I.drift ? 1.55 : 1) * (vf < -.5 ? -1 : 1);
      this.yawR += (turn - this.yawR) * (1 - Math.exp(-7.5 * q * dt));
      const d = Math.exp(-1.2 * dt); this.pitchV *= d; this.rollV *= d;
      if (was > .35) { this.landed = was; this.thump = -this.vy; } this.air = 0;
      this.drifting = Math.abs(vl) > (I.drift ? 3.6 : 6) && vf > 11;
      if (this.drifting) this.nitro = Math.min(100, this.nitro + 15 * dt);
    } else {
      this.air += dt; this.drifting = false; if (this.air > .35) this.nitro = Math.min(100, this.nitro + 14 * dt);
      const want = Math.atan2(this.vy, Math.max(8, av)) * .55 - I.gas * .06;
      this.pitchV += ((want - this.pitch) * 9 - this.pitchV * 3.2) * dt; this.rollV += (-this.roll * 7 - this.rollV * 3) * dt; this.yawR += (I.steer * .5 - this.yawR) * dt * 1.5;
    }
    this.vf = vf; this.vl = vl;
    this.vx = vf * sy + vl * cy; this.vz = vf * cy - vl * sy;
    // cliffs act as walls
    const v = Math.hypot(this.vx, this.vz);
    if (v > .5) {
      const px = this.x + this.vx / v * 2, pz = this.z + this.vz / v * 2, h = world.height(px, pz);
      if (h > this.y + .1) { const gx = world.height(px + 1.2, pz) - world.height(px - 1.2, pz), gz = world.height(px, pz + 1.2) - world.height(px, pz - 1.2), g = Math.hypot(gx, gz), s = g / 2.4; if (s > .95) this.bounce(gx / g, gz / g, .25); }
    }
    this.x = clamp(this.x + this.vx * dt, -392, 392); this.z = clamp(this.z + this.vz * dt, -392, 392); this.y += this.vy * dt; this.yaw += this.yawR * dt;
    this.pitch = clamp(this.pitch + this.pitchV * dt, -.95, .95); this.roll = clamp(this.roll + this.rollV * dt, -.8, .8);
    const floor = world.height(this.x, this.z) + .32; if (this.y < floor) { this.y = floor; if (this.vy < 0) this.vy *= -.1; }
    for (const s of world.solids) { const dx = s.x - this.x, dz = s.z - this.z, r = s.r + 1.15, d2 = dx * dx + dz * dz; if (d2 < r * r && this.y < s.y + 2.5 + s.r) { const d = Math.sqrt(d2) || 1; this.x = s.x - dx / d * r; this.z = s.z - dz / d * r; this.bounce(dx / d, dz / d, .35); } }
    this.locate(world);
  }
  locate(world) {       // nearest point of the road, searched locally so nobody can skip ahead
    const { S, M } = world.track; let best = 1e9, bi = 0;
    for (let k = -8; k <= 8; k++) { const s = S[(this.idx + k + M) % M], d = (s.x - this.x) ** 2 + (s.z - this.z) ** 2; if (d < best) { best = d; bi = k; } }
    this.prog += bi; this.idx = (this.idx + bi + M) % M; this.off = Math.sqrt(best);
  }
  bounce(nx, nz, e) { const v = this.vx * nx + this.vz * nz; if (v > 0) { this.vx -= nx * v * (1 + e); this.vz -= nz * v * (1 + e); this.hit = Math.max(this.hit, v); } }
  // speed the road ahead allows here with braking room counted in, and the slowest corner soon to come
  limit(world, a, brake) {
    const { S, M, step } = world.track; let lim = 99, room = 99;
    for (let k = 1; k < 34; k++) { const c = S[(this.idx + k) % M].cv * a, m = Math.sqrt(c * c + 2 * BRAKE * .7 * brake * Math.max(0, k - 2) * step); if (m < lim) lim = m; if (k < 20 && c < room) room = c; }
    return [lim, room];
  }
  // driving help for people: how much to steer to keep following the road at the present distance from its middle
  guide(world) {
    const { S, M, step } = world.track, s = S[this.idx], v = Math.hypot(this.vx, this.vz), a = S[(this.idx + Math.round((6 + v * .4) / step)) % M], side = clamp((this.x - s.x) * s.tz - (this.z - s.z) * s.tx, -4.5, 4.5);
    const tx = a.x + a.tz * side - this.x, tz = a.z - a.tx * side - this.z, L = Math.hypot(tx, tz); let d = Math.atan2(tx, tz) - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    return Math.abs(d) > 1.2 ? Math.sign(d) : clamp(2 * Math.max(v, 5) * Math.sin(d) / L / Math.max(.3, maxTurn(Math.max(v, 3), world.course.grip)), -1, 1);
  }
  // computer driver: racing line, late braking, clean air, boost where it pays. Only the inputs below are its to use.
  think(world, cars, t, dt) {
    const { S, M, step } = world.track, D = this.ai || PRO, I = this.in, v = Math.hypot(this.vx, this.vz), s = S[this.idx], at = k => S[(this.idx + k + M) % M];
    const side = (this.x - s.x) * s.tz - (this.z - s.z) * s.tx, far = 6 + v * .36, n = Math.round(far / step), a = at(n);
    // how fast each coming corner allows, given the room left to brake for it
    let [lim, room] = this.limit(world, D.a, D.brake);
    let lane = lerp(this.lane || 0, a.line, D.line) + D.wob * (Math.sin(t * .9 + this.seed) + Math.sin(t * .37 + this.seed * 3));
    // a boost can within reach, if it costs no time
    if (this.nitro < 72 && D.boost && room > 24) { let b = 1e9, bo = 0; for (const k of world.cans) { const f = ((k.i - this.idx) % M + M) % M * step; if (k.t > 0 || f < 5 || f > 26 + v) continue; const c = Math.abs(k.o - side) + f * .05; if (c < b) { b = c; bo = k.o; } } if (b < 3 + D.boost * 3) lane = bo; }
    // traffic: pass on the side with more room, leave space when level, cover the inside when pressed
    for (const o of cars) {
      if (o === this) continue; const dx = o.x - this.x, dz = o.z - this.z, f = dx * s.tx + dz * s.tz, l = dx * s.tz - dz * s.tx, close = v - (o.vx * s.tx + o.vz * s.tz), os = side + l;
      if (f > 1.5 && f < 7 + Math.max(0, close) * (.7 + D.pass * .7) && Math.abs(os - lane) < 2.8) {
        const L = os - 3.3, R = os + 3.3, inn = Math.sign(at(n + 8).bend) * D.pass * 1.5; lane = R > 6.4 ? L : L < -6.4 ? R : Math.abs(L - side) + inn < Math.abs(R - side) - inn ? L : R;
      } else if (Math.abs(f) <= 3.6 && Math.abs(l) < 3.2) lane = l > 0 ? Math.min(lane, os - 2.9) : Math.max(lane, os + 2.9);
      else if (D.pass > .8 && f < -3 && f > -13 && close < -1 && room > 27) lane = lerp(lane, os, .6);
    }
    this.want = lerp(this.want ?? side, clamp(lane, -6, 6), 1 - Math.exp(-(3 + D.pass * 3) * dt));
    const tx = a.x + a.tz * this.want - this.x, tz = a.z - a.tx * this.want - this.z, L = Math.hypot(tx, tz), go = v > 4 ? Math.atan2(this.vx, this.vz) : this.yaw;
    let d = Math.atan2(tx, tz) - (this.vf < 0 ? this.yaw : this.yaw * .6 + (this.yaw + Math.atan2(Math.sin(go - this.yaw), Math.cos(go - this.yaw))) * .4); d = Math.atan2(Math.sin(d), Math.cos(d));
    const aim = 2 * Math.max(v, 5) * Math.sin(clamp(d, -1.4, 1.4)) / L; I.steer = lerp(I.steer, clamp(aim / Math.max(.3, maxTurn(Math.max(v, 3), world.course.grip)), -1, 1), 1 - Math.exp(-(8 + 14 * D.line) * dt));
    if (Math.abs(side) > 8) lim = Math.min(lim, 20);
    I.gas = v > lim + 1.5 ? -1 : v > lim ? 0 : 1; I.drift = false;
    const need = D.boost > .9 ? 8 : D.boost > .7 ? 22 : D.boost ? 45 : 80;
    I.boost = I.gas > 0 && !this.air && Math.abs(d) < .2 && this.nitro > (I.boost ? 1 : need) && lim > v + 4 && room > v * (D.boost > .7 ? .95 : 1.15);
    this.stuck = v < 2.5 ? this.stuck + dt : Math.max(0, this.stuck - dt * 3);
    if (this.stuck > .9 && this.stuck < 2.2) { I.gas = -1; I.steer = -Math.sign(d || 1); }      // back out before giving up
  }
  // a car somebody else is driving: follow the last report, predicted forward
  follow(world, dt) {
    const T = this.net; T.age += dt; const p = T.age < .7 ? 1 : 0; for (const k of ['x', 'y', 'z']) T[k] += T['v' + k] * dt * p; T.yaw += T.yawR * dt * p;
    const far = Math.hypot(T.x - this.x, T.z - this.z) > 9, k = far ? 1 : 1 - Math.exp(-11 * dt), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), turn = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    this.vx = T.vx * p; this.vy = T.vy * p; this.vz = T.vz * p; this.x = lerp(this.x + this.vx * dt, T.x, k); this.z = lerp(this.z + this.vz * dt, T.z, k); this.y = Math.max(lerp(this.y + this.vy * dt, T.y, k), world.height(this.x, this.z) + .32);
    this.yaw = turn(this.yaw, T.yaw); this.pitch = lerp(this.pitch, T.pitch, k); this.roll = lerp(this.roll, T.roll, k); this.vf = this.vx * sy + this.vz * cy; this.vl = this.vx * cy - this.vz * sy; this.yawR = T.yawR;
    for (const w of this.w) { w.x = this.x + cy * w.lx + sy * w.lz; w.z = this.z - sy * w.lx + cy * w.lz; w.g = world.height(w.x, w.z); w.c = w.g + H0 - (this.y + Math.sin(this.pitch) * w.lz + Math.sin(this.roll) * w.lx); w.on = w.c > 0; }
    this.air = this.w.some(w => w.on) ? 0 : this.air + dt; if (far) this.idx = ((T.prog % world.track.M) + world.track.M) % world.track.M; this.locate(world); this.prog = T.prog;
  }
  pack() { const r = v => Math.round(v * 100) / 100; return [r(this.x), r(this.y), r(this.z), r(this.yaw % 6.283185), r(this.pitch), r(this.roll), r(this.vx), r(this.vy), r(this.vz), r(this.yawR), r(this.in.steer), this.boosting ? 1 : 0, this.prog, r(this.done || 0)]; }
  unpack(a, lag) {
    if (!Array.isArray(a) || a.length !== 14 || !a.every(Number.isFinite)) return; const c = v => clamp(v, -80, 80);
    this.net = { age: 0, x: clamp(a[0], -400, 400), y: clamp(a[1], -80, 200), z: clamp(a[2], -400, 400), yaw: a[3], pitch: clamp(a[4], -1, 1), roll: clamp(a[5], -1, 1), vx: c(a[6]), vy: c(a[7]), vz: c(a[8]), yawR: clamp(a[9], -4, 4), prog: Math.round(clamp(a[12], -100, 1e5)) }; this.in.steer = clamp(a[10], -1, 1); this.boosting = !!a[11];
    // the report left the other machine a moment ago: carry the car on along its curve to where it is now
    const T = this.net; for (let t = clamp(+lag || 0, 0, .4); t > 0; t -= .05) { const h = Math.min(t, .05), s = Math.sin(T.yawR * h), k = Math.cos(T.yawR * h), x = T.vx; T.vx = x * k + T.vz * s; T.vz = T.vz * k - x * s; T.x += T.vx * h; T.z += T.vz * h; T.yaw += T.yawR * h; }
    if (a[13] > 0 && !this.done) this.done = a[13];
  }
  draw(dt, far) {
    const m = this.model; m.far(!!far); m.g.position.set(this.x, this.y, this.z); m.g.rotation.set(0, this.yaw, 0); m.body.rotation.set(-this.pitch, 0, this.roll);
    this.w.forEach((w, i) => {
      w.vis = lerp(w.vis ?? .25, clamp(w.c, 0, .5), 1 - Math.exp(-30 * dt)); const y = -H0 + WR + w.vis, W = m.wheels[i];
      w.spin += (w.on || i < 2 ? this.vf : this.vf + this.in.gas * 14) / WR * dt; W.h.position.set(w.lx, y, w.lz); W.h.rotation.y = i < 2 ? this.steerVis || 0 : 0; W.w.rotation.x = w.spin;
      const s = Math.sign(w.lx); link(m.arms[i][0], s * .4, -.08, w.lz, s * .82, y, w.lz); link(m.arms[i][1], s * .44, .46, w.lz, s * .8, y + .08, w.lz);
    });
    this.steerVis = lerp(this.steerVis || 0, this.in.steer * .68, 1 - Math.exp(-12 * dt));
    m.flame.visible = this.boosting; if (this.boosting) m.flame.scale.z = .7 + Math.random() * .5;
  }
}
function hitCars(cars) {          // each player moves only the cars it owns; the other half happens on the other screen
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, R = 2.5; if (a.net && b.net || d > R || Math.abs(a.y - b.y) > 1.5) continue;
    const nx = dx / d, nz = dz / d, p = (R - d) / 2, v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz, k = Math.max(0, v) * .6;
    for (const [c, s] of [[a, -1], [b, 1]]) { if (!c.net) { c.x += s * nx * p; c.z += s * nz * p; c.vx += s * nx * k; c.vz += s * nz * k; } if (v > 0) c.hit = Math.max(c.hit, v); }
  }
}
