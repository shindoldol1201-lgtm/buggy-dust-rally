// Course data, terrain, scenery. Exposes COURSES, buildWorld(scene, course).
const HALF = 400, N = 320, CELL = 2.5, W = N + 1, ROAD = 8;


const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };


const COURSES = [
  { id: 'canyon', name: '붉은 협곡', note: '점프대 많음', seed: 11, grip: 1, edge: 34, hills: 15, mesa: 24,
    pts: [[0,-250],[140,-260],[250,-190],[240,-60],[130,-20],[110,80],[220,150],[200,270],[60,280],[-20,180],[-110,130],[-130,230],[-250,220],[-290,90],[-200,0],[-240,-130],[-150,-240]],
    jumps: [.07, .2, .41, .58, .73, .9], whoops: [[.13, .17], [.8, .84]],
    ground: ['#d98a52', '#c26a3a'], road: '#e8b483', rut: '#a9683f', rock: ['#a8431f', '#d9804a', '#7f2f18'],
    sky: ['#3f8fc4', '#f6cf9f'], sun: [-.5, .55, -.5], light: '#fff0d6', amb: ['#bcdcf0', '#a8603a'], dust: [.86, .62, .42], detail: 'gravel', puddles: [.03, .3, .5, .66], sunK: 3.3, skyK: 1.05, dens: .0012, wind: [2.6, .1, 1.2], air: [.9, .62, .38, .35, .035],
    grade: { expo: .7, sat: 1.12, con: 1.1, tint: [1.04, 1, .94], lift: [.012, .006, .022], gain: [1.02, 1, .98] }, far: ['mesa', '', 95], plant: 'cactus', plants: 230 },
  { id: 'coast', name: '산호 해변', note: '빠른 모래길', seed: 29, grip: .93, edge: -26, hills: 11, mesa: 0, sea: -3,
    pts: [[0,-200],[120,-230],[230,-180],[280,-60],[230,50],[120,50],[40,-20],[-50,40],[0,160],[130,170],[160,270],[30,300],[-120,260],[-150,140],[-260,90],[-290,-50],[-190,-110],[-130,-190]],
    jumps: [.1, .3, .52, .7, .86], whoops: [[.18, .23], [.6, .65]],
    ground: ['#f2d79b', '#dcb873'], road: '#d9b47c', rut: '#ad8450', rock: ['#b99a72', '#e0c79c', '#94785a'],
    sky: ['#1f86c9', '#d5f0ee'], sun: [.5, .7, -.4], light: '#fff3dc', amb: ['#b9d8ea', '#a88a62'], dust: [.94, .83, .62], detail: 'ripple', sunK: 3.1, skyK: 1.1, dens: .0006, wind: [3, .1, 1], air: [1, .95, .85, .25, .03],
    grade: { expo: .58, sat: 1.3, con: 1.15, tint: [1.02, 1, .98], lift: [0, .01, .02], gain: [1.02, 1.01, .99] }, far: ['cone', '#5f8f62', 24, 1], plant: 'palm', plants: 260 },
  { id: 'snow', name: '눈 덮인 고개', note: '미끄럽고 굽이짐', seed: 47, grip: .72, edge: 62, hills: 24, bank: 7, mesa: 0,
    pts: [[0,-280],[130,-250],[180,-150],[90,-70],[150,20],[270,10],[310,130],[220,230],[90,200],[10,110],[-80,180],[-60,290],[-200,290],[-290,180],[-230,60],[-120,20],[-90,-80],[-210,-130],[-270,-230],[-130,-300]],
    jumps: [.14, .36, .5, .69, .93], whoops: [[.26, .3]],
    ground: ['#f3f6fb', '#d3deec'], road: '#a98d78', rut: '#6d5546', rock: ['#5f6675', '#858c9b', '#474c59'],
    sky: ['#3f74b5', '#f3d9cf'], sun: [.6, .42, .5], light: '#ffeeda', amb: ['#c8d9f2', '#8fa0bb'], dust: [.93, .94, .97], detail: 'snow', puddles: [.05, .2, .43, .6, .8], sunK: 2.9, skyK: .95, dens: .0012, wind: [1.6, -1.5, .7], air: [1, 1, 1, .85, .06],
    grade: { expo: .58, sat: 1.2, con: 1.17, tint: [1, 1, 1.03], lift: [.004, .012, .034], gain: [1.03, 1, .98] }, far: ['cone', '#7f8ca6', 190, 0, '#f4f7fc'], plant: 'pine', plants: 460 },
  { id: 'forest', name: '진흙 숲길', note: '좁은 굽이, 웅덩이', seed: 83, grip: .86, edge: 44, hills: 17, bank: 7, mesa: 0,
    pts: [[0,-300],[110,-290],[170,-200],[110,-120],[170,-40],[290,-60],[320,60],[230,130],[110,90],[60,170],[140,260],[60,310],[-70,270],[-50,150],[-60,40],[-170,60],[-200,180],[-300,160],[-310,20],[-230,-60],[-120,-70],[-90,-160],[-190,-200],[-180,-290],[-90,-310]],
    jumps: [.09, .37, .62, .88], whoops: [[.2, .23], [.7, .73]],
    ground: ['#66743c', '#48582c'], road: '#85654a', rut: '#4d3626', rock: ['#5b5a50', '#7d7b6c', '#3f4038'],
    sky: ['#6f9ab4', '#e4eadf'], sun: [.5, .62, .35], light: '#fff2d8', amb: ['#c3d6d8', '#5d6b40'], dust: [.5, .38, .27], detail: 'gravel', puddles: [.04, .14, .26, .32, .45, .54, .67, .8, .94], sunK: 2.9, skyK: .9, dens: .0014, wind: [.7, -.25, .4], air: [.95, 1, .7, .3, .035],
    grade: { expo: .66, sat: 1.16, con: 1.12, tint: [1, 1.02, .96], lift: [.004, .014, .012], gain: [1.02, 1.01, .97] }, far: ['cone', '#6f8a72', 90], plant: 'fir', plants: 620, bush: 'fern' },
  { id: 'volcano', name: '검은 화산', note: '용암 옆 급경사', seed: 61, grip: .95, edge: -30, hills: 20, mesa: 0, sea: -4, lava: 1, cone: 78,
    pts: [[0,-230],[110,-250],[200,-190],[190,-90],[260,0],[240,110],[150,150],[130,250],[10,270],[-90,220],[-190,240],[-270,150],[-210,60],[-250,-50],[-180,-140],[-90,-170]],
    jumps: [.08, .22, .39, .55, .7, .9], whoops: [[.3, .34], [.78, .82]],
    ground: ['#36322f', '#242121'], road: '#6a605b', rut: '#332d2b', rock: ['#1f1c1c', '#393230', '#110f10'],
    sky: ['#454a66', '#c98468'], sun: [-.62, .4, .5], light: '#ffe0c0', amb: ['#8a7f9a', '#6a4030'], dust: [.42, .37, .35], detail: 'gravel', sunK: 2.9, skyK: .85, dens: .0016, wind: [.7, 1.1, .4], air: [4, 1.1, .25, .9, .045],
    grade: { expo: .84, sat: 1.12, con: 1.12, tint: [1.02, 1, 1], lift: [.014, .008, .016], gain: [1.03, 1, .97] }, far: ['cone', '#2c272c', 150, 1], plant: 'dead', plants: 90, basalt: 130 },
  { id: 'dunes', name: '노을 사구', note: '고속 언덕', seed: 37, grip: .9, edge: 30, hills: 20, mesa: 0, dune: 17,
    pts: [[0,-290],[150,-300],[280,-220],[300,-80],[200,0],[240,120],[310,220],[200,310],[50,270],[-30,160],[-130,100],[-200,190],[-290,270],[-320,130],[-270,-10],[-160,-70],[-210,-180],[-130,-270]],
    jumps: [.06, .17, .3, .44, .57, .71, .85, .95], whoops: [[.22, .27], [.5, .54], [.76, .8]],
    ground: ['#e3a565', '#cf8c4c'], road: '#dca066', rut: '#a5673a', rock: ['#a5603a', '#cf8a58', '#7c4028'],
    sky: ['#4c62a6', '#ffb27a'], sun: [-.78, .3, .42], light: '#ffc890', amb: ['#a9a4d0', '#a86a40'], dust: [.93, .66, .42], detail: 'ripple', sunK: 3.4, skyK: .9, dens: .0011, wind: [3.4, .05, 1.4], air: [1, .72, .45, .4, .035],
    grade: { expo: .74, sat: 1.16, con: 1.1, tint: [1.03, 1, .97], lift: [.014, .006, .026], gain: [1.03, 1, .97] }, far: ['cone', '#c08a62', 60], plant: 'cactus', plants: 60, bones: 9 }
];

// Learned in practice laps, one character per 15 m of road: how much faster or slower than the bend alone suggests.
const PACE = {
  canyon: "cchgXFDDMOKKFGIFKTSSOSRW[^KEEECAEFFMX][_Z\\WMOWJJILHSMWTQNLVKJO]a`bddbbg`dUTGBDGRILEBERgtpuuwvwwphdg[CKPMLNFFAERLLMOUQVUpxo\\`ZQTTTMHHHDLW[prrrrxnhrov",
  coast: "_ggnnxmiiqqdddlllldddLEDDDDDFFFFFMPSaaeNNMGFADDDGY`ddddddfkkmffmddjmd````BDDDDBFKPfddddddddd````ddDFFFHFFDDDDKdillliijjjjjdZUTQHHDDDEDEIIJEEDPPddccaaaZ",
  snow: "RMRPPVVd_ZLMUWW[adHGGJJFGXquxkkkhckpuxxrUV\\VOKWUQUiur]WPGKQOMFGRXbqjVcf\\b_cehxxxxpnHOORWTTO[o]DDFIMTUUORGIEBEIW]UPNKNJJGGJQef^gam_eejnnTPWZRJLLV_kxtxxxxvFDJLOHMVnjxltmqnjOP",
  forest: "LFCCDINYfof[QQGGEIIFDMT\\ddaaa\\YSSTXUX_faSS[[[_ctwxxxpRWWXX[UZ^aSPOKOOMNTRXX^`k_[[QMWIQRNPUPUY^ikxxxxxhNLNOIEHT_osa`i]XPSKJFObYMUQLJIJVYmWPVTMKNLQ[ctii______addsspKKLLEFIZ[gb^cccc^qxxxxxxxZPP",
  volcano: "l\\SGGIFDDIIFUSqxxkoFDJKJJIGOXaxxxxuuaUbb^`WXP]SVTXT^rxrxlWa[XLMMLDKJWtflhhnnIHKNQQQQYWke]]V_hvvvmkilsqvvvooxxxxxxxxxxxr",
  dunes: "[NKLLLLLEDEIMPRRTXXWUEDDDDEFGTOUDDDDDDDKY`bYUOIDDDDDDDNHXbbbb\\\\XODDDDEEEHHHMSc]cceee[LDDDDDDDIObb\\\\\\__HEEEEDDLOYDDDDHP^`bbbbbbbbULHDGDDDFFFWloohbjj[GGGDDDDDEOP__gd"
};

function makeNoise(seed) {
  const r = rng(seed), P = new Float32Array(65536).map(r);
  const at = (x, y) => P[((x * 73) ^ (y * 40503) ^ (x * y)) & 65535];
  const n2 = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = (i & 255) + 1, b = (j & 255) + 1, c = (i + 1 & 255) + 1, d = (j + 1 & 255) + 1;
    return lerp(lerp(at(a, b), at(c, b), u), lerp(at(a, d), at(c, d), u), v) * 2 - 1;
  };
  return (x, y, o = 1) => { let s = 0, a = 1, t = 0; for (; o--; a *= .5, x = x * 2 + 17, y = y * 2 + 31) { s += n2(x, y) * a; t += a; } return s / t; };
}

// The racing line, evenly sampled: x, z, heading, height, safe speed.
function makeTrack(c, noise) {
  const curve = new THREE.CatmullRomCurve3(c.pts.map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal');
  curve.arcLengthDivisions = 2000;
  const M = Math.round(curve.getLength() / 2.5), step = curve.getLength() / M;
  const S = [];
  for (let i = 0; i < M; i++) { const p = curve.getPointAt(i / M), t = curve.getTangentAt(i / M); S.push({ x: p.x, z: p.z, tx: t.x, tz: t.z, h: noise(p.x / 190, p.z / 190, 2) * c.hills }); }
  const raw = S.map(s => s.h);
  S.forEach((s, i) => { let a = 0; for (let k = -14; k <= 14; k++) a += raw[(i + k + M) % M]; s.h = a / 29; });
  for (const j of c.jumps) {              // kicker: long rise, short drop
    const at = Math.round(j * M);
    for (let k = -7; k <= 4; k++) S[(at + k + M) % M].h += 2.5 * (k <= 0 ? smooth(-8, 1, k) : 1 - k / 5);
    S[at].jump = true;
  }
  for (const [a, b] of c.whoops) for (let i = Math.round(a * M), e = Math.round(b * M), k = 0; i < e; i++, k++) S[i].h += .42 * (1 - Math.cos(k * Math.PI / 3)) * .7;
  const puddles = (c.puddles || []).map((f, n) => {
    const at = Math.round(f * M), h = S[at].h, s = S[at], o = n % 2 ? 2 : -2;
    for (let k = -20; k <= 20; k++) { const p = S[(at + k + M) % M]; p.h = lerp(h, p.h, smooth(7, 20, Math.abs(k))); }
    return { i: at, x: s.x + s.tz * o, z: s.z - s.tx * o, tx: s.tx, tz: s.tz, level: h - .07 };
  });
  for (let i = 0; i < M; i++) {
    const a = S[(i - 3 + M) % M], b = S[(i + 3) % M];
    let d = Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz); d = Math.atan2(Math.sin(d), Math.cos(d));
    S[i].curve = d / (6 * step);
    S[i].v = Math.min(60, Math.sqrt(19 * c.grip / Math.max(Math.abs(S[i].curve), .001)));
  }
  for (let k = 0; k < 2; k++) for (let i = M - 1; i >= 0; i--) S[i].v = Math.min(S[i].v, Math.sqrt(S[(i + 1) % M].v ** 2 + 2 * 11 * step));
  raceLine(S, step, c.grip, PACE[c.id]); return { S, M, step, puddles };
}

// Fastest way round: the path of least bending inside the road, then how quickly each point of it can be taken.
function raceLine(S, step, grip, know) {
  const M = S.length, n = M >> 1, half = 5.4, P = Array.from({ length: n }, (_, i) => S[i * 2]), o = new Float64Array(n), X = i => { i = (i + n) % n; return P[i].x + P[i].tz * o[i]; }, Z = i => { i = (i + n) % n; return P[i].z - P[i].tx * o[i]; };
  for (const [h, r] of [[8, 500], [4, 500], [2, 400], [1, 300]]) for (let k = 0; k < r; k++) for (let i = 0; i < n; i++) {
    const dx = X(i - 2 * h) - 4 * X(i - h) + 6 * X(i) - 4 * X(i + h) + X(i + 2 * h), dz = Z(i - 2 * h) - 4 * Z(i - h) + 6 * Z(i) - 4 * Z(i + h) + Z(i + 2 * h);
    o[i] = clamp(o[i] - (dx * P[i].tz - dz * P[i].tx) / 6 * .9, -half, half);
  }
  for (let k = 0; k < 12; k++) { const q = o.slice(); for (let i = 0; i < n; i++) o[i] = (q[(i + n - 1) % n] + 2 * q[i] + q[(i + 1) % n]) / 4; }
  for (let i = 0; i < M; i++) { const a = (i >> 1) % n; S[i].line = i & 1 ? (o[a] + o[(a + 1) % n]) / 2 : o[a]; }
  const lx = S.map(s => s.x + s.tz * s.line), lz = S.map(s => s.z - s.tx * s.line);
  for (let i = 0; i < M; i++) {
    const a = (i - 3 + M) % M, b = (i + 3) % M, h1 = Math.atan2(lx[i] - lx[a], lz[i] - lz[a]), h2 = Math.atan2(lx[b] - lx[i], lz[b] - lz[i]), d = Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1));
    S[i].bend = d / (3 * step); S[i].cv = Math.min(70, Math.sqrt(30 * lerp(1, grip, .8) / Math.max(Math.abs(S[i].bend), .001)));
  }
  // practice laps taught the drivers which stretches need care: jumps into bends, crests, washboard
  if (know) for (let i = 0; i < M; i++) { const p = i / M * know.length, a = p | 0, f = k => (know.charCodeAt(k % know.length) - 40) / 50; S[i].cv = Math.min(75, S[i].cv * lerp(f(a), f(a + 1), p - a)); }
}

function merge(parts, mr) {
  const P = [], Nn = [], C = [], Z = [], col = new THREE.Color();
  for (const [geo, color, m] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    const p = g.attributes.position.array, n = g.attributes.normal.array, z = mr && mr(color) || [0, .85]; col.set(color).convertSRGBToLinear();
    for (let i = 0; i < p.length; i += 3) { P.push(p[i], p[i+1], p[i+2]); Nn.push(n[i], n[i+1], n[i+2]); C.push(col.r, col.g, col.b); Z.push(z[0], z[1], 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aMR', new THREE.Float32BufferAttribute(Z, 3));
  return g;
}
const mat = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
// Models made in Blender (buggy-model.js, props-model.js): int16 positions, int8 normals, material ids, occlusion, indices.
const unpacked = new Map();
function unpack(p) {
  if (unpacked.has(p)) return unpacked.get(p);
  const s = atob(p.d), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const n = p.v, q = new Int16Array(b.buffer, 0, n * 3), pos = new Float32Array(n * 3), k = p.s || 8000; for (let i = 0; i < n * 3; i++) pos[i] = q[i] / k;
  let o = n * 11; o += o & 1; const r = { n, mat: b.subarray(n * 9, n * 10), ao: b.subarray(n * 10, n * 11), pos: new THREE.BufferAttribute(pos, 3), nor: new THREE.BufferAttribute(new Int8Array(b.buffer, n * 6, n * 3), 3, true), ix: new THREE.BufferAttribute(new Uint16Array(b.buffer, o, p.t * 3), 1) };
  unpacked.set(p, r); return r;
}
function modelGeo(model, name, look) {          // look: material name -> [colour, metal, rough, glow]
  const p = unpack(model.parts[name]), g = new THREE.BufferGeometry(), C = new Float32Array(p.n * 3), R = new Float32Array(p.n * 3), L = model.mats.map(m => { const l = look(m); return [lin(l[0]).multiplyScalar(l[3] || 1), l[1], l[2]]; });
  for (let i = 0; i < p.n; i++) { const [c, m, r] = L[p.mat[i]]; C.set([c.r, c.g, c.b], i * 3); R.set([m, r, p.ao[i] / 255], i * 3); }
  g.setAttribute('position', p.pos); g.setAttribute('normal', p.nor); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aMR', new THREE.BufferAttribute(R, 3)); g.setIndex(p.ix); return g;
}
const propGeo = (name, col = {}) => modelGeo(PROPS_MODEL, name, m => { const l = PROPS_MODEL.look[m] || ['#ffffff', 0, .8]; return [col[m] || l[0], l[1], l[2], m === 'lamp' ? 3 : 1]; });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; return t;
}

function buildWorld(scene, c, pmrem) {
  const root = new THREE.Group(), R = rng(c.seed * 7), noise = makeNoise(c.seed);
  const track = makeTrack(c, noise), { S, M } = track;
  const D = new Float32Array(W * W).fill(999), TH = new Float32Array(W * W), H = new Float32Array(W * W);

  // distance to road and road height, stamped segment by segment
  for (let i = 0; i < M; i++) {
    const a = S[i], b = S[(i + 1) % M], dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz, rad = 24;
    const gi = Math.round((a.x + HALF) / CELL), gj = Math.round((a.z + HALF) / CELL);
    for (let j = Math.max(0, gj - rad); j <= Math.min(N, gj + rad); j++) for (let k = Math.max(0, gi - rad); k <= Math.min(N, gi + rad); k++) {
      const x = k * CELL - HALF, z = j * CELL - HALF, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / L, 0, 1);
      const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t), q = j * W + k;
      if (d < D[q]) { D[q] = d; TH[q] = lerp(a.h, b.h, t); }
    }
  }
  for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) {
    const x = k * CELL - HALF, z = j * CELL - HALF, q = j * W + k, d = D[q];
    let h = noise(x / 190, z / 190, 2) * c.hills + noise(x / 38 + 50, z / 38, 3) * 3.4;
    if (c.mesa) { const m = noise(x / 75 + 9, z / 75, 3); h += (smooth(.02, .14, m) * .55 + smooth(.25, .33, m) * .45) * c.mesa * smooth(17, 34, d); }
    if (c.dune) { const w = noise(x / 150, z / 150, 2) * 1.6, r = 1 - Math.min(1, Math.abs(noise(x / 95 + w, z / 160 - w)) * 2.4); h += r * r * c.dune * smooth(12, 44, d); }
    if (c.cone) { const r = Math.hypot(x, z) + noise(x / 26, z / 26, 2) * 9; h += (c.cone * Math.pow(smooth(150, 14, r), 1.5) - 26 * smooth(24, 8, r)) * smooth(11, 60, d); }
    if (c.sea !== undefined) h += Math.max(0, noise(x / 60, z / 60, 2)) * 7 * smooth(15, 40, d) + 3;
    if (c.bank) h += smooth(14, 60, d) * (c.bank + 9 * noise(x / 55, z / 55, 3));
    const e = Math.max(Math.abs(x), Math.abs(z)), r = Math.max(e, Math.hypot(x, z) * .86);
    h += smooth(325, 398, r + noise(x / 50, z / 50) * 14) * smooth(12, 40, d) * c.edge * (1 + .35 * noise(x / 40, z / 40, 2));
    if (d < 60) h = lerp(TH[q] + .9 * smooth(ROAD - .5, ROAD + 3.5, d) + noise(x / 7, z / 7) * .3 * smooth(5, 10, d), h, smooth(ROAD + 2, ROAD + 24, d));
    if (c.sea !== undefined && d < 60) h = Math.max(h, lerp(c.sea + 1.4, -99, smooth(20, 60, d)));
    H[q] = h;
  }
  if (c.sea !== undefined) for (const s of S) s.h = Math.max(s.h, c.sea + 1.4);

  const WET = new Float32Array(W * W);
  for (let q = 0; q < W * W; q++) {
    const x = q % W * CELL - HALF, z = (q / W | 0) * CELL - HALF;
    if (c.sea !== undefined && !c.lava) WET[q] = smooth(c.sea + 1.3, c.sea + .1, H[q]);
    for (const p of track.puddles) { const dx = x - p.x, dz = z - p.z, a = dx * p.tx + dz * p.tz, b = dx * p.tz - dz * p.tx, e = Math.hypot(a / 9, b / 6.2); if (e < 2) { H[q] -= .42 * (1 - smooth(.35, 1.05, e)); WET[q] = Math.max(WET[q], 1 - smooth(1, 1.7, e)); } }
  }
  const sample = (A, x, z) => {
    const u = clamp((x + HALF) / CELL, 0, N - .001), v = clamp((z + HALF) / CELL, 0, N - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * W + i;
    return (A[q] * (1 - a) + A[q + 1] * a) * (1 - b) + (A[q + W] * (1 - a) + A[q + W + 1] * a) * b;
  };
  const height = (x, z) => sample(H, x, z), dist = (x, z) => sample(D, x, z);

  // ---- ground mesh
  const pos = new Float32Array(W * W * 3), nor = new Float32Array(W * W * 3), uv = new Float32Array(W * W * 2), v = new THREE.Vector3();
  for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) {
    const q = j * W + k; pos.set([k * CELL - HALF, H[q], j * CELL - HALF], q * 3); uv.set([k / N, 1 - j / N], q * 2);
    v.set(H[j * W + Math.max(0, k - 1)] - H[j * W + Math.min(N, k + 1)], 2 * CELL, H[Math.max(0, j - 1) * W + k] - H[Math.min(N, j + 1) * W + k]).normalize();
    nor.set([v.x, v.y, v.z], q * 3);
  }
  const T = 2048, px = x => (x + HALF) / (2 * HALF) * T;
  const map = canvasTex(T, T, g => {
    const s = document.createElement('canvas'); s.width = s.height = W;
    const sg = s.getContext('2d'), im = sg.createImageData(W, W), A = new THREE.Color(c.ground[0]), B = new THREE.Color(c.ground[1]);
    for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) {
      const q = j * W + k, t = clamp(.5 + noise(k / 14, j / 14, 3) * .9, 0, 1); let r = lerp(A.r, B.r, t), gg = lerp(A.g, B.g, t), b = lerp(A.b, B.b, t);
      if (c.lava) { const w = smooth(c.sea + 2.6, c.sea, H[q]); r = lerp(r, .42, w); gg = lerp(gg, .1, w); b = lerp(b, .03, w); }
      else if (c.sea !== undefined) { const w = smooth(c.sea + 1.6, c.sea + .2, H[q]); r *= 1 - .3 * w; gg *= 1 - .27 * w; b *= 1 - .2 * w; const gr = smooth(.1, .4, noise(k / 18 + 5, j / 18, 2)) * smooth(18, 34, D[q]) * smooth(1, 4, H[q] - c.sea); r = lerp(r, .53, gr); gg = lerp(gg, .66, gr); b = lerp(b, .33, gr); }
      im.data.set([r * 255, gg * 255, b * 255, 255], q * 4);
    }
    sg.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, T, T);
    g.lineCap = g.lineJoin = 'round';
    const line = (off, wob, w, col, al) => {
      g.strokeStyle = col; g.globalAlpha = al; g.lineWidth = w * T / 800; g.beginPath();
      for (let i = 0; i <= M; i++) { const p = S[i % M], o = off + wob * noise(i % M / 9 + off * 7, off * 3) * Math.sin(i / M * Math.PI); g.lineTo(px(p.x + p.tz * o), px(p.z - p.tx * o)); }
      g.stroke();
    };
    line(0, 1.5, 21, c.road, .3); line(0, 1.2, 18, c.road, .5); line(0, .8, 15.5, c.road, .95);
    for (let i = 0; i < 9; i++) line(-5 + i * 1.25, 3, .5 + (i % 3) * .25, c.rut, .22);
    for (const o of [-2.6, -1, 1.1, 2.7]) line(o, 1.8, .65, c.rut, .45);
    g.globalAlpha = 1;
    // start line
    const s0 = S[0]; g.save(); g.translate(px(s0.x), px(s0.z)); g.rotate(Math.atan2(s0.tz, s0.tx));
    const u = T / 800; for (let i = -8; i < 8; i++) for (let k = 0; k < 2; k++) { g.fillStyle = (i + k) & 1 ? '#fff' : '#141414'; g.fillRect(k * u - u, i * u, u, u); }
    g.restore();
  });
  map.anisotropy = 8;
  // baked per vertex: road distance, wetness, sky visibility (large-scale occlusion), sun visibility
  const sun = new THREE.Vector3(...c.sun).normalize(), aX = new Float32Array(W * W * 4), hAt = (k, j) => H[clamp(j, 0, N) * W + clamp(k, 0, N)];
  const sl = Math.hypot(sun.x, sun.z), sx = sun.x / sl, sz = sun.z / sl, rise = sun.y / sl;
  for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) {
    const q = j * W + k, h = H[q]; let occ = 0, lit = 1;
    for (const [a, b] of [[1, 0], [.7, .7], [0, 1], [-.7, .7], [-1, 0], [-.7, -.7], [0, -1], [.7, -.7]]) { let m = 0; for (const s of [1, 2, 4, 7, 11]) m = Math.max(m, (hAt(Math.round(k + a * s), Math.round(j + b * s)) - h) / (s * CELL)); occ += m / Math.hypot(1, m); }
    for (let s = 2; s < 46; s += s < 12 ? 1 : 3) lit = Math.min(lit, 1 - smooth(-.06, .07, (hAt(Math.round(k + sx * s), Math.round(j + sz * s)) - h - .3) / (s * CELL) - rise));
    aX.set([D[q], WET[q], 1 - occ / 8 * .85, lit], q * 4);
  }
  const gm = std({ map, terrain: { ground: c.detail, rock: c.rock, snow: c.id === 'snow' } });
  const att = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), uv: new THREE.BufferAttribute(uv, 2), aX: new THREE.BufferAttribute(aX, 4) };
  for (let cj = 0; cj < 8; cj++) for (let ci = 0; ci < 8; ci++) {
    const ix = []; let lo = 1e9, hi = -1e9;
    for (let j = cj * 40; j < cj * 40 + 40; j++) for (let k = ci * 40; k < ci * 40 + 40; k++) { const q = j * W + k; ix.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); lo = Math.min(lo, H[q]); hi = Math.max(hi, H[q]); }
    const g = new THREE.BufferGeometry(); for (const n in att) g.setAttribute(n, att[n]); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(ci * 100 - 350, (lo + hi) / 2, cj * 100 - 350), Math.hypot(75, (hi - lo) / 2 + 3));
    const m = new THREE.Mesh(g, gm); m.receiveShadow = m.castShadow = true; root.add(m);
  }

  // ---- sky, sea, far ridge
  const sky = makeSky(c, sun); sky.renderOrder = -1; sky.frustumCulled = false; root.add(sky);
  const es = new THREE.Scene(), em = makeSky(c, sun, true); es.add(em); const env = pmrem.fromScene(es, .01, .1, 200); em.geometry.dispose(); em.material.dispose(); scene.environment = env.texture;
  scene.fog = new THREE.Fog(lin(c.sky[1]).multiplyScalar(c.skyK * .82), 170, 1500);
  const waters = [], range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
  if (c.sea !== undefined) { const l = [-1500, ...range(-400, 400, 160), 1500]; waters.push(makeWater(l, l, c.sea, height, c, sun, true)); if (c.cone) { let y = -99; for (const [a, b] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]]) y = Math.max(y, height(a, b)); const r = range(-30, 30, 24); waters.push(makeWater(r, r, y + 2, height, c, sun, true)); } }
  for (const p of track.puddles) { const g = v => (Math.round((v + HALF) / CELL) * CELL) - HALF, x = g(p.x), z = g(p.z); waters.push(makeWater(range(x - 12.5, x + 12.5, 20), range(z - 12.5, z + 12.5, 20), p.level, height, c, sun, false)); }
  waters.forEach(w => root.add(w));
  const far = [];
  for (let i = 0; i < 34; i++) {
    const [kind, fcol, tall, gaps, cap] = c.far, a = i / 34 * 6.283 + R() * .1, r = 640 + R() * 330, w = 50 + R() * 90, h = tall * (.5 + R());
    if (gaps && i % 4) continue;
    if (kind === 'mesa') far.push([new THREE.CylinderGeometry(w * .8, w * 1.05, h, 9), c.rock[1], mat(Math.cos(a) * r, h / 2 - 5, Math.sin(a) * r, 0, R() * 3)], [new THREE.CylinderGeometry(w * 1.05, w * 1.9, h * .5, 9), c.rock[0], mat(Math.cos(a) * r, h * .2, Math.sin(a) * r)]);
    else { const t = c.cone ? .22 : 0; far.push([new THREE.CylinderGeometry(w * 1.9 * t, w * 1.9, h, 9), fcol, mat(Math.cos(a) * r, h / 2 - 8, Math.sin(a) * r, 0, R() * 3)]); if (cap) far.push([new THREE.ConeGeometry(w * 1.9 * .56, h * .56, 9), cap, mat(Math.cos(a) * r, h * .73 - 6, Math.sin(a) * r, 0, R() * 3)]); }
  }
  const fm = new THREE.Mesh(merge(far), std({ det: 'rock', scale: .02, bump: .8 })); root.add(fm);

  // ---- scenery
  const vm = std({ det: 'gravel', scale: .6, bump: .45 }), rockM = std({ det: 'rock', scale: .28, bump: 1.1 }), solids = [], Q = new THREE.Object3D();
  // Instances are grouped into 100 m squares, so squares out of sight cost nothing and distant ones use the light model.
  const fields = [], field = (hi, lo, list, o = {}) => {
    const cell = {}; if (!hi.boundingSphere) hi.computeBoundingSphere(); const br = hi.boundingSphere.radius + hi.boundingSphere.center.length();
    for (const m of list) { const k = Math.floor(m.elements[12] / 100) + ',' + Math.floor(m.elements[14] / 100); (cell[k] = cell[k] || []).push(m); }
    for (const k in cell) {
      const l = cell[k], ctr = new THREE.Vector3(); let r = 0; for (const m of l) ctr.add(v.setFromMatrixPosition(m)); ctr.divideScalar(l.length); for (const m of l) r = Math.max(r, v.setFromMatrixPosition(m).distanceTo(ctr) + br * m.getMaxScaleOnAxis());
      const own = g => { const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(g.index); q.boundingSphere = new THREE.Sphere(ctr, r); return q; };
      const im = new THREE.InstancedMesh(own(hi), o.mat || vm, l.length); l.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; root.add(im); fields.push({ im, ctr, r, hi: im.geometry, lo: lo && own(lo), max: o.max || 1e9 });
    }
  };
  const lod = (p, near) => { for (const f of fields) { const d = Math.max(0, p.distanceTo(f.ctr) - f.r); f.im.visible = d < f.max * (near < 40 ? .6 : 1); if (f.lo) f.im.geometry = d < near ? f.hi : f.lo; } };
  const scatter = (name, count, o) => {
    const names = [].concat(name), list = names.map(() => []); let n = 0;
    for (let t = 0; t < count * 30 && n < count; t++) {
      let x, z;
      if (R() < .75) { const s = S[R() * M | 0], a = (R() < .5 ? -1 : 1) * (o.near + R() * R() * 75); x = s.x + s.tz * a; z = s.z - s.tx * a; } else { x = (R() - .5) * 760; z = (R() - .5) * 760; }
      if (Math.abs(x) > 385 || Math.abs(z) > 385 || dist(x, z) < o.near) continue;
      const h = height(x, z), sl = Math.hypot(height(x + 2, z) - h, height(x, z + 2) - h) / 2;
      if (sl > o.slope || (c.sea !== undefined && h < c.sea + 1.2)) continue;
      const k = o.min + R() * (o.max - o.min);
      Q.position.set(x, h - (o.sink || .1) * k, z); Q.rotation.set(o.tilt ? (R() - .5) * o.tilt : 0, R() * 6.28, o.tilt ? (R() - .5) * o.tilt : 0); Q.scale.set(k, k * (.85 + R() * .3), k); Q.updateMatrix(); list[n++ % names.length].push(Q.matrix.clone());
      if (o.r) solids.push({ x, z, r: o.r * k, y: h });
    }
    names.forEach((q, i) => list[i].length && field(propGeo(q, o.col), PROPS_MODEL.parts[q + 'Lo'] && propGeo(q + 'Lo', o.col), list[i], { mat: o.mat, max: o.far }));
  };
  const stone = { rock: c.rock[1] };
  scatter(c.plant, c.plants, { near: 14, slope: .6, min: .75, max: 1.5, r: .5 });
  scatter(['rockA', 'rockB', 'rockC'], 200, { mat: rockM, near: 14, slope: .8, min: .5, max: 2.6, r: .85, tilt: .7, sink: .25, col: stone });
  scatter('pebble', 380, { mat: rockM, near: 9.5, slope: 1, min: .1, max: .32, tilt: 1, far: 90, col: { rock: c.rock[0] } });
  if (c.id !== 'volcano') scatter('grass', c.dune ? 260 : 700, { near: 9.5, slope: .7, min: .6, max: 1.6, far: 120, col: c.id === 'snow' ? { grass: '#8d8a72', grass2: '#a7a48e' } : c.id === 'forest' ? { grass: '#6f8a3a', grass2: '#8a9a48' } : {} });
  if (c.bush) scatter(c.bush, 800, { near: 9.5, slope: .7, min: .7, max: 1.7, far: 120 });
  if (c.id === 'forest') scatter('dead', 50, { near: 15, slope: .6, min: .6, max: 1.2, r: .4 });
  if (c.basalt) scatter('basalt', c.basalt, { mat: rockM, near: 15, slope: .9, min: .7, max: 2.4, r: .95, tilt: .25, col: { rock: c.rock[1] } });
  if (c.bones) scatter('bones', c.bones, { near: 24, slope: .3, min: .7, max: 1.25, r: 1, sink: .4 });

  // flags along the road, arrow boards and tyre walls outside tight bends
  const along = (list, turn, f) => list.map(([i, o]) => { const s = S[i % M], x = s.x + s.tz * o, z = s.z - s.tx * o; if (f) f(x, z); Q.position.set(x, height(x, z) - .05, z); Q.rotation.set(0, Math.atan2(s.tx, s.tz) + turn, 0); Q.scale.set(1, 1, 1); Q.updateMatrix(); return Q.matrix.clone(); });
  const fl = []; for (let i = 12; i < M; i += 22) for (const s of [-1, 1]) fl.push([i, s * (ROAD + 2.6)]);
  field(propGeo('flag'), null, along(fl, 0), { max: 260 });
  const ar = [[], []], tyre = []; let last = -99;
  for (let i = 0; i < M; i++) if (Math.abs(S[i].curve) > .021 && i - last > 6) { last = i; const o = -Math.sign(S[i].curve); ar[o < 0 ? 0 : 1].push([i, o * (ROAD + 3.2)]); if (dist(S[(i + 3) % M].x + S[(i + 3) % M].tz * o * (ROAD + 4), S[(i + 3) % M].z - S[(i + 3) % M].tx * o * (ROAD + 4)) > ROAD + 2.5) tyre.push([i + 3, o * (ROAD + 4)]); }
  field(propGeo('tyres'), null, along(tyre, Math.PI / 2, (x, z) => solids.push({ x, z, r: 1.1, y: height(x, z) })), { max: 260 });
  ar.forEach((l, k) => { if (!l.length) return;
    const tex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#141414'; for (let i = 0; i < 3; i++) { const x = 30 + i * 74, a = k ? 0 : 46, b = k ? 46 : 0; g.beginPath(); g.moveTo(x + a, 12); g.lineTo(x + a + 28, 12); g.lineTo(x + b + 28, 64); g.lineTo(x + a + 28, 116); g.lineTo(x + a, 116); g.lineTo(x + b, 64); g.fill(); } });
    const pg = new THREE.PlaneGeometry(2.4, 1.1); pg.translate(0, 1.35, .05); const at = along(l, Math.PI); field(propGeo('board'), null, at, { max: 300 }); field(pg, null, at, { mat: plain({ p: { map: tex } }), max: 300 }); });

  // start arch
  const s0 = S[0], arch = new THREE.Group(), am = new THREE.Mesh(propGeo('arch', { lamp: '#fff6df' }), vm); am.castShadow = true; arch.add(am);
  for (const x of [-10, 10]) solids.push({ x: s0.x + s0.tz * x, z: s0.z - s0.tx * x, r: .9, y: s0.h });
  const bt = canvasTex(1024, 104, (g, w, h) => { g.fillStyle = '#141414'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (i + j & 1) { g.fillStyle = '#fff'; g.fillRect(i * 26, j * 26, 26, 26); g.fillRect(w - 26 - i * 26, j * 26, 26, 26); } g.fillStyle = '#fff'; g.font = '70px "Black Han Sans","Malgun Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('흙먼지 랠리 출발', w / 2, h / 2 + 4); });
  for (const s of [0, Math.PI]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 2), plain({ p: { map: bt } })); p.position.set(0, 6.6, s ? -.33 : .33); p.rotation.y = s; arch.add(p); }
  arch.position.set(s0.x, s0.h, s0.z); arch.rotation.y = Math.atan2(s0.tx, s0.tz); root.add(arch);

  // paddock tents and crowd by the start
  const tents = [[], [], []], fans = Array.from({ length: 9 }, () => []);
  for (let i = 0; i < 9; i++) { const k = (M - 34 + i * 6) % M, s = S[k], o = 16 + R() * 3; tents[i % 3].push(...along([[k, o]], -Math.PI / 2, (x, z) => solids.push({ x, z, r: 2.9, y: height(x, z) }))); }
  for (let i = 0; i < 110; i++) { const q = R() < .5 ? -1 : 1; fans[i % 9].push(...along([[(M - 34 + (R() * 56 | 0)) % M, q * (11.2 + R() * 2.4)]], -q * Math.PI / 2 + (R() - .5) * .9)); }
  tents.forEach((l, i) => { const p = { cloth: ['#f2f2f2', '#1c1c1c', '#8c8c8c'][i] }; field(propGeo('tent', p), propGeo('tentLo', p), l); });
  fans.forEach((l, i) => l.length && field(propGeo(['fanA', 'fanB', 'fanC'][i % 3], { cloth: ['#e8e8e8', '#d14a34', '#2f6fae', '#e0b13a', '#3c7a4e', '#2a2a2a', '#b56a9a', '#6fa8b8', '#c98a4a'][i], skin: ['#e9b48c', '#8a5a3c', '#f2cba6'][(i / 3 | 0) % 3], cloth2: ['#30343c', '#5a5348', '#22262e'][(i + (i / 3 | 0)) % 3] }), null, l, { max: 220 }));

  // boost cans
  const cg = propGeo('can'), cans = [], cmat = std({ emissive: new THREE.Color(.05, .3, .9) });
  for (let i = 50; i < M - 20; i += Math.round(M / 9)) for (const o of [-4, 0, 4]) { const s = S[i], x = s.x + s.tz * o, z = s.z - s.tx * o, m = new THREE.Mesh(cg, cmat); m.position.set(x, height(x, z) + 1.1, z); m.castShadow = true; root.add(m); cans.push({ m, x, z, t: 0, i, o }); }

  // ---- light
  const dir = new THREE.DirectionalLight(lin(c.light), c.sunK * 1.05), sunC = v3(lin(c.light)).multiplyScalar(c.sunK);
  dir.castShadow = true; const sh = dir.shadow; sh.mapSize.set(2048, 2048); Object.assign(sh.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 }); sh.bias = -.0004; sh.normalBias = .05;
  root.add(dir, dir.target); scene.add(root);
  const water = (x, z) => { if (c.lava) return -1e3; if (c.sea !== undefined) return c.sea; for (const p of track.puddles) if (Math.abs(x - p.x) < 11 && Math.abs(z - p.z) < 11) return p.level; return -1e3; };
  const L = v => Math.pow(v, 2.2);
  return { lod, water, waters, sunC, dustC: c.dust.map(L), root, track, height, dist, solids, cans, sun, dir, sky, course: c,
    dispose() { scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); env.dispose(); sh.map && sh.map.dispose(); } };
}
