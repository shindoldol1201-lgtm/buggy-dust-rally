"""Models the scenery in Blender, saves props.blend and writes ../props-model.js.
Run:  python build_props.py [--render prefix] [--fast]     (needs `pip install bpy`)
Every prop stands on y = 0. A part called fooLo is the version drawn far away."""
import kit
from kit import *
import random
from mathutils import noise as mnoise
for m in list(bpy.data.materials): bpy.data.materials.remove(m)
MATS.clear()
for n, h, m, r in (('bark', '6b4a32', 0, .9), ('bark2', '8d6b48', 0, .9), ('leaf', '3f8a3d', 0, .6), ('leaf2', '6aa648', 0, .6), ('needle', '24483a', 0, .85), ('needle2', '34604a', 0, .85), ('snow', 'eef4fb', 0, .7), ('cactus', '4f7a48', 0, .7), ('cactus2', '3c633b', 0, .75), ('bloom', 'e0568a', 0, .6),
    ('dead', '4a3a30', 0, .95), ('rock', '9a8a7a', 0, .9), ('grass', 'a8a052', 0, .85), ('grass2', '7f8c46', 0, .85), ('bone', 'e6dcc6', 0, .7), ('black', '151515', 0, .6), ('white', 'f2f2f2', 0, .55), ('steel', '8c8f94', .9, .4), ('rubber', '1c1b1a', 0, .95), ('cloth', 'cfcfcf', 0, .9), ('cloth2', '30343c', 0, .9), ('skin', 'd9a27c', 0, .7), ('gas', '1f6fe0', .4, .3), ('lamp', 'fff6df', 0, .2)):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]; MATS[n] = (tuple((v / 12.92 if v < .04 else ((v + .055) / 1.055) ** 2.4) for v in c), m, r); material(n, *MATS[n])
random.seed(5); U = random.uniform; V3 = Vector

def blade(a, tip, w, up, mat, keel=.35):
    """a closed sliver from a to tip, w wide: leaf, needle bough or grass."""
    a, tip = V3(a), V3(tip); d = (tip - a); s = d.cross(V3(up)).normalized() * w / 2; m = a.lerp(tip, .38); u = s.cross(d).normalized() * w * keel
    return [a, m + s, tip, m - s, m + u], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (0, 3, 2, 1)], mat
def bunch(blades):
    vs, fs, mats, mi = [], [], [], []
    for v, f, m in blades:
        if m not in mats: mats.append(m)
        for q in f: fs.append([len(vs) + i for i in q]); mi.append(mats.index(m))
        vs += v
    return mesh([tuple(v) for v in vs], fs, mats, mi)
def ribbed(path, r, mat, ribs, n, dome=3):
    P = [V3(p) for p in path]; vs, fs = [], []; rings = [(P[i], (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(), r * (.86 if i == 0 else 1)) for i in range(len(P))]; e, t = P[-1], rings[-1][1]
    for k in range(1, dome + 1): a = k / dome * math.pi / 2; rings.append((e + t * r * math.sin(a), t, r * max(.05, math.cos(a))))
    ref = V3((0, 0, 1))
    for p, t, q in rings:
        x = t.cross(ref).normalized(); y = x.cross(t)
        for i in range(n): a = i / n * math.tau; k = q * (1 + .11 * math.cos(ribs * a)); vs.append(tuple(p + x * math.cos(a) * k + y * math.sin(a) * k))
    for j in range(len(rings) - 1):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; fs.append((a, b, b + n, a + n))
    fs += [tuple(range(n)), tuple((len(rings) - 1) * n + i for i in range(n))]; return mesh(vs, fs, [mat])
def stem(pts, rs, mat, n=7):
    P = [V3(p) for p in pts]; vs, fs = [], []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); x = t.cross(V3((.3, .1, 1))).normalized(); y = x.cross(t)
        vs += [tuple(p + (x * math.cos(k / n * math.tau) + y * math.sin(k / n * math.tau)) * rs[i]) for k in range(n)]
    for j in range(len(P) - 1):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; fs.append((a, b, b + n, a + n))
    fs += [tuple(range(n)), tuple((len(P) - 1) * n + i for i in range(n))]; return mesh(vs, fs, [mat])

# ---------------------------------------------------------------- plants, each with a light version
for lo in ('', 'Lo'):
    setpart('cactus' + lo); n, m = (24, 12) if not lo else (8, 1)
    ribbed([(0, y, 0) for y in ((-.3, .4, 1.4, 2.6, 3.6, 4.3) if not lo else (-.3, 4.3))], .38, 'cactus', 12 if not lo else 0, n, 3 if not lo else 1)
    for s, h, t, r in ((1, 1.6, 1.75, .25), (-1, 2.25, 1.35, .23)):
        el = [(s * .25, h, 0), (s * .70, h + .02, 0), (s * .98, h + .22, .02), (s * 1.06, h + .6, .03), (s * 1.06, h + t, .03)]; ribbed(el if not lo else el[::2] + [el[-1]][:0], r, 'cactus2', 9 if not lo else 0, 18 if not lo else 6, 3 if not lo else 1)
    if not lo: bunch([blade((x + math.cos(a) * .03, y, z + math.sin(a) * .03), (x + math.cos(a) * .15, y + .13, z + math.sin(a) * .15), .10, (0, 1, 0), 'bloom') for x, y, z in ((0, 4.66, 0), (1.06, 3.58, .03), (-1.06, 3.8, .03)) for a in [i / 5 * math.tau for i in range(5)]])

    setpart('palm' + lo); K = 12 if not lo else 4; T = [(.75 * (i / K) ** 1.7, -.3 + 7.2 * i / K, .12 * math.sin(i / K * 3)) for i in range(K + 1)]
    pts, rs = [], []
    for i, p in enumerate(T):
        r = .30 - .13 * i / K + (.10 if i == 0 else 0); pts.append(p); rs.append(r * 1.12)
        if not lo and i < K: q = V3(p).lerp(V3(T[i + 1]), .88); pts.append(tuple(q)); rs.append(r * .86)
    stem(pts, rs, 'bark2', 9 if not lo else 5); top = V3(T[-1]); L = []
    for i in range(13 if not lo else 9):
        a = i * 2.4; lift = .85 - (i % 3) * .55; D = V3((math.cos(a), 0, math.sin(a))); ln = U(2.6, 3.2); f = lambda t: top + D * ln * t * (1 - .12 * t) + V3((0, lift * t * 1.5 - 2.3 * t * t, 0)); mat = 'leaf' if i % 3 else 'leaf2'
        if lo: L += [blade(f(0), f(.55), .62, (0, 1, 0), mat, .15), blade(f(.45), f(1), .62, (0, 1, 0), mat, .15)]; continue
        L += [blade(f(k / 4), f((k + 1.15) / 4), .07, (0, 1, 0), 'leaf2') for k in range(4)]
        for k in range(1, 12):
            t = k / 11.5; p = f(t); g = (f(t + .02) - p).normalized(); sd = g.cross(V3((0, 1, 0))).normalized(); w = .85 * math.sin(math.pi * min(1, .16 + t * .86)) + .12
            for s in (1, -1): L.append(blade(p, p + (sd * s * .82 + g * .6 - V3((0, .32, 0))) * w, .13, (0, 1, 0), mat, .12))
    bunch(L)
    if not lo:
        for k in range(4): a = k * 1.7; lathe([(-.17, .02), (-.12, .11), (0, .16), (.12, .11), (.17, .02)], (top.x + math.cos(a) * .24, top.y - .22, top.z + math.sin(a) * .24), (.2, 1, 0), 'bark', 8)

    for kind in ('pine', 'fir'):
        setpart(kind + lo); snow = kind == 'pine'; H = 7.4 if snow else 8.6; stem([(0, -.4, 0), (0, H * .5, 0), (0, H * .96, 0)], [.26, .15, .03], 'bark', 7 if not lo else 4); L = []
        if lo:
            for k in range(5):
                y = 1.3 + k * (H - 2.2) / 4.6; r = (2.15 if snow else 1.9) * (1 - k / 5.6); vs = [(0, y + H * .25, 0)] + [(math.cos(i / 14 * math.tau) * r * (1 if i % 2 else .62), y - (.25 if i % 2 else 0), math.sin(i / 14 * math.tau) * r * (1 if i % 2 else .62)) for i in range(14)]
                mesh(vs, [(0, i + 1, (i + 1) % 14 + 1) for i in range(14)] + [tuple(range(14, 0, -1))], ['needle2' if k % 2 else 'needle', 'snow'], [1 if snow and i % 4 in (0, 1) else 0 for i in range(14)] + [0])
            continue
        W = 9 if snow else 11
        for k in range(W):
            y = 1.15 + k * (H - 1.75) / W; r = (2.2 if snow else 1.95) * (1 - k / (W + .9)) ** .85; m = max(5, 10 - k // 2)
            for i in range(m):
                a = i / m * math.tau + k * 1.3 + U(-.15, .15); q = r * U(.82, 1.1); D = V3((math.cos(a), 0, math.sin(a))); b = V3((0, y + U(-.08, .08), 0)); tip = b + D * q + V3((0, -.30 * q + (.10 if snow else .16) * q, 0)); sd = V3((-D.z, 0, D.x)); mat = 'needle' if (i + k) % 2 else 'needle2'
                L.append(blade(b + D * .05, tip, (.50 if snow else .74) * q ** .6, (0, 1, 0), mat, .22))
                for s in (1, -1): c = b.lerp(tip, .42); L.append(blade(c, c + (D * .55 + sd * s * .55) * q * .55 - V3((0, .10 * q, 0)), (.28 if snow else .42) * q ** .6, (0, 1, 0), mat, .25))
                if snow and i % 3 != 1: L.append(blade(b + D * q * .22 + V3((0, .06, 0)), b.lerp(tip, .93) + V3((0, .085, 0)), .36 * q ** .6, (0, 1, 0), 'snow', .30))
        L.append(blade((0, H * .88, 0), (0, H + .25, 0), .22, (1, 0, 0), 'snow' if snow else 'needle2', .6)); bunch(L)

setpart('dead')
def grow(p, d, l, r, k):
    q = p + d * l * .5 + V3((U(-1, 1), U(-.3, .6), U(-1, 1))) * l * .10; e = p + d * l; stem([p, q, e], [r, r * .8, r * .55], 'dead', 7 if k > 1 else 4)
    if k:
        for i in range(3 if k > 1 else 2): a = i * 2.2 + U(0, 1); grow(p + d * l * U(.55, .98), (d * .75 + V3((math.cos(a), U(-.1, .35), math.sin(a))) * .8).normalized(), l * U(.48, .66), r * .5, k - 1)
grow(V3((0, -.3, 0)), V3((.10, 1, .04)).normalized(), 3.0, .26, 3)

# ---------------------------------------------------------------- stone
def stone(name, seed, stretch, cuts, sub=3):
    setpart(name); R = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); pl = [(V3((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-.3, 1))).normalized(), R.uniform(.55, .82)) for _ in range(cuts)]
    for v in bm.verts:
        p = v.co.copy(); p *= 1 + .16 * mnoise.noise(p * 1.4 + V3((seed, 0, 0)))
        for n, d in pl:
            o = p.dot(n) - d
            if o > 0: p -= n * o * .92
        p *= 1 + .05 * mnoise.noise(p * 4.5 + V3((0, seed, 0))); v.co = V3((p.x * stretch[0], p.y * stretch[2], p.z * stretch[1]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); add(me, ['rock'])
stone('rockA', 3, (1, .85, 1.1), 11); stone('rockB', 8, (1.25, .62, .95), 10); stone('rockC', 14, (.85, 1.25, .9), 13); stone('pebble', 21, (1, .7, 1), 6, 1)
setpart('basalt')
for i in range(17): a = i * 2.4; r = .33 * math.sqrt(i); h = 3.6 * math.exp(-r * .75) * U(.75, 1.15); lathe([(-.6, .215), (h, .205)], (math.cos(a) * r, 0, math.sin(a) * r), (U(-.05, .05) + math.cos(a) * r * .06, 1, U(-.05, .05) + math.sin(a) * r * .06), 'rock', 6, bevel=.02, bs=1)
setpart('bones')                                                                            # something enormous died in the dunes
sp = lambda t: V3((0, 1.1 + 3.0 * math.sin(math.pi * min(1, t * 1.05 + .08)), 7 - 15 * t)); stem([sp(i / 16) for i in range(17)], [.30 - .012 * i for i in range(17)], 'bone', 8)
for i in range(1, 11):
    p = sp(i / 13); w = 2.5 * math.sin(math.pi * (.18 + i / 15)); stem([p + V3((0, .1, 0)), p + V3((0, .62, .05))], [.17, .05], 'bone', 5)
    for s in (1, -1):
        if (i, s) in ((4, 1), (8, -1)): continue
        stem([p, p + V3((s * w * .62, .15, .1)), p + V3((s * w, -p.y * .42, .2)), p + V3((s * w * .86, -p.y * .85, .3)), p + V3((s * w * .5, -p.y - .3, .35))], [.15, .15, .13, .10, .05], 'bone', 6)
h = V3((0, .75, 9.2)); hard = [(1.9, .10, .22, .18), (1.2, .02, .42, .34), (.3, .10, .62, .48), (-.6, .25, .85, .66), (-1.3, .35, .70, .60), (-1.8, .40, .35, .34)]
loft([(h.z + z, 0, h.y + y, w, q, 2.4) for z, y, w, q in hard], ['bone'], n=14, sub=1)
for s in (1, -1): lathe([(-.10, .24), (.02, .20)], (s * .62, h.y + .42, h.z - .25), (s, .45, .4), 'black', 10); stem([h + V3((s * .55, .55, -1.2)), h + V3((s * 1.25, 1.05, -1.7)), h + V3((s * 1.65, 1.9, -1.4)), h + V3((s * 1.6, 2.6, -.7))], [.20, .17, .10, .02], 'bone', 7)
for lo in ('grass', 'fern'):
    setpart(lo); L = []
    for i in range(15 if lo == 'grass' else 10):
        a = i * 2.4; r = .06 + .012 * i; D = V3((math.cos(a), 0, math.sin(a))); t = U(.7, 1.1)
        if lo == 'grass': b = D * r; m = b + V3((0, .5 * t, 0)) + D * .12; L += [blade(b, m, .05, D, 'grass' if i % 2 else 'grass2', .5), blade(m - V3((0, .06, 0)), m + V3((0, .30 * t, 0)) + D * .26, .038, D, 'grass' if i % 2 else 'grass2', .5)]
        else: m = D * .42 * t + V3((0, .42, 0)); L += [blade(D * .04, m, .20, (0, 1, 0), 'leaf', .2), blade(D * .36 * t + V3((0, .38, 0)), D * .95 * t + V3((0, .20, 0)), .22, (0, 1, 0), 'leaf2' if i % 2 else 'leaf', .2)]
    bunch(L)

# ---------------------------------------------------------------- race furniture
setpart('arch')
for s in (1, -1):
    x = s * 10; Q = [(x + a, z) for a in (-.42, .42) for z in (-.42, .42)]
    for px, z in Q: tube([(px, -2, z), (px, 8.0, z)], .055, 'black')
    for k in range(9):
        y = -.5 + k; f = 1 if k % 2 else -1
        for z in (-.42, .42): tube([(x - .42 * f, y, z), (x + .42 * f, y + 1, z)], .028, 'steel', res=1)
        for px in (x - .42, x + .42): tube([(px, y, -.42 * f), (px, y + 1, .42 * f)], .028, 'steel', res=1)
    box((x, .30, 0), (1.5, .75, 1.5), 'white', .08); box((x, .30, .0), (1.54, .18, 1.54), 'black', .02)
    box((x, 8.12, 0), (1.1, .14, 1.1), 'black', .03)
    for k in range(3): box((s * (8.4 - .02 * k), 5.0 - k * .36, .30), (.62, .34, .42), 'black', .03, (.05 + .09 * k, 0, 0))
for y in (5.42, 7.78):
    for z in (-.33, .33): tube([(-10.4, y, z), (10.4, y, z)], .06, 'black')
for k in range(20): x = -9.5 + k; f = 1 if k % 2 else -1; tube([(x - .5, 7.78, -.33 * f), (x + .5, 7.78, .33 * f)], .028, 'steel', res=1)
box((0, 6.6, 0), (20.6, 2.2, .62), 'black', .03)
for k in range(9): x = -8 + k * 2; tube([(x, 7.8, .33), (x, 8.1, .95)], .025, 'steel'); lathe([(-.16, .07), (-.10, .15), (.05, .17)], (x, 8.08, 1.0), (0, -.75, .6), 'black', 12); lathe([(0, .155), (.012, 0)], (x, 8.045, 1.035), (0, -.75, .6), 'lamp', 12)

setpart('tent'); n = 8; f = lambda u, v: 2.55 + 1.55 * (1 - max(abs(u), abs(v))) ** 1.35 - .10 * (1 - abs(u * v)) * max(abs(u), abs(v)) ** 6
G = [[((i / n * 2 - 1) * 2.9, f(i / n * 2 - 1, j / n * 2 - 1), (j / n * 2 - 1) * 2.9) for i in range(n + 1)] for j in range(n + 1)]; sheet(G, 'cloth', .03, 0)
for a in range(4):
    M = Matrix.Rotation(a * math.pi / 2, 3, 'Y'); sheet([[tuple(M @ V3((x, y - (.10 * abs(math.sin((x + 2.9) * 2.17)) if y < 2.4 else 0), 2.9))) for x in [-2.9 + k * 5.8 / 16 for k in range(17)]] for y in (2.56, 2.25)], 'white', .02, 0); p = M @ V3((2.8, 0, 2.8)); tube([(p.x, -.8, p.z), (p.x, 2.55, p.z)], .05, 'steel'); box((p.x, .08, p.z), (.42, .16, .42), 'black', .03)
box((-.9, .85, -1.6), (2.6, .07, .85), 'steel', .01); box((-.9, .42, -1.6), (2.4, .78, .7), 'cloth2', .03); box((-1.5, 1.05, -1.6), (.55, .34, .34), 'black', .02); box((-.5, .99, -1.6), (.42, .22, .30), 'gas', .02)
for k in range(3): lathe([(-.13, .24), (-.15, .38), (-.11, .47), (.11, .47), (.15, .38), (.13, .24)], (1.7, .16 + k * .31, -1.5), (0, 1, 0), 'rubber', 16, cap=False)

def person(name, arms, lean=0, hat=False):
    setpart(name); hip = .92; top = V3((0, 1.46, lean))
    for s in (1, -1): stem([(s * .10, hip, 0), (s * .12, .5, .03), (s * .14, .05, -.01)], [.095, .075, .06], 'cloth2', 6); box((s * .145, .05, .05), (.10, .10, .26), 'black', .02, bs=1)
    loft([(0, 0, 0, .16, .11, 2.3)] * 0 or [(-.1, 0, 0, .1, .1, 2), (.1, 0, 0, .1, .1, 2)], ['cloth'], n=6, sub=0) if False else None
    vs, n = [], 10
    for y, w, d, z in ((.88, .15, .11, 0), (1.10, .155, .11, lean * .3), (1.34, .20, .12, lean * .8), (1.45, .17, .10, lean), (1.50, .07, .07, lean)): vs += [(math.cos(i / n * math.tau) * w, y, z + math.sin(i / n * math.tau) * d) for i in range(n)]
    mesh(vs, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(4) for i in range(n)] + [tuple(range(n)), tuple(4 * n + i for i in range(n))], ['cloth'])
    for s, (e, h) in zip((1, -1), arms): a = V3((s * .20, 1.41, lean)); e, h = V3(e), V3(h); stem([a, e], [.062, .05], 'cloth', 6); stem([e, h], [.045, .035], 'skin', 6); lathe([(-.05, .02), (0, .05), (.06, .02)], h, (h - e), 'skin', 6)
    lathe([(0, .05), (.06, .05)], (0, 1.49, lean), (0, 1, 0), 'skin', 8); lathe([(-.14, .03), (-.10, .08), (0, .105), (.09, .09), (.135, .03)], (0, 1.67, lean + .01), (0, 1, 0), 'skin', 10)
    if hat: lathe([(.02, .112), (.10, .10), (.145, .03)], (0, 1.67, lean), (0, 1, 0), 'cloth', 10); box((0, 1.70, lean + .14), (.16, .018, .13), 'cloth', .006, bs=1)
    else: lathe([(.0, .108), (.09, .10), (.15, .03)], (0, 1.675, lean - .018), (0, 1, -.12), 'cloth2', 10)
person('fanA', (((.42, 1.62, .05), (.34, 1.95, .10)), ((-.42, 1.62, .05), (-.30, 1.98, .06))), .02, True)
person('fanB', (((.33, 1.20, .02), (.16, 1.16, .24)), ((-.33, 1.20, .02), (-.12, 1.20, .26))), .03)
person('fanC', (((.40, 1.60, .10), (.44, 1.95, .02)), ((-.30, 1.16, 0), (-.28, .90, .08))), -.02, True)

setpart('can')
lathe([(-.52, .16), (-.50, .26), (-.42, .30), (.26, .30), (.40, .22), (.47, .11), (.52, .11)], (0, 0, 0), (0, 1, 0), 'gas', 20); lathe([(-.16, .308), (.12, .308)], (0, 0, 0), (0, 1, 0), 'white', 20)
lathe([(-.20, .31), (-.16, .31)], (0, 0, 0), (0, 1, 0), 'black', 20); lathe([(.12, .31), (.16, .31)], (0, 0, 0), (0, 1, 0), 'black', 20); lathe([(.52, .07), (.64, .07)], (0, 0, 0), (0, 1, 0), 'steel', 10); tube([(-.16, .62, 0), (.16, .62, 0)], .03, 'steel'); lathe([(-.03, .10), (.03, .10)], (0, .70, 0), (0, 1, 0), 'black', 12)
setpart('flag'); tube([(0, -.4, 0), (0, 2.6, 0), (.10, 3.5, 0), (.55, 3.95, 0)], .028, 'steel', .5, 1)
E = [(.75, .62), (1.25, .74), (1.9, .80), (2.5, .82), (3.1, .78), (3.6, .66), (3.9, .52)]; X = lambda y: .02 if y < 2.6 else .02 + .42 * ((y - 2.6) / 1.35) ** 2
for a, b, m in ((0, 2, 'black'), (1, 6, 'white')): sheet([[(X(y) + (w - X(y)) * u, y, .05 * math.sin(u * 5 + y * 2)) for u in (0, .33, .66, 1)] for y, w in E[a:b + 1]], m, .012, 0)
sheet([[(X(y) + (w - X(y)) * u, y, .05 * math.sin(u * 5 + y * 2) ) for u in (0, .33, .66, 1)] for y, w in ((2.2, .815), (2.55, .82))], 'black', .024, 0)
setpart('board')
for s in (1, -1): tube([(s * .95, -.5, -.10), (s * .95, 2.05, -.10)], .05, 'black'); tube([(s * .95, 1.5, -.12), (s * .95, -.2, -.95)], .035, 'steel')
box((0, 1.35, -.02), (2.62, 1.32, .06), 'black', .02)
setpart('tyres')
for i, (x, z) in enumerate(((-1.0, 0), (0, .05), (1.0, -.02), (-.5, -.86), (.5, -.84))):
    for k in range(3 if i < 3 else 2): lathe([(-.13, .26), (-.155, .40), (-.11, .50), (.11, .50), (.155, .40), (.13, .26)], (x + U(-.05, .05), .16 + k * .315, z + U(-.05, .05)), (U(-.03, .03), 1, U(-.03, .03)), 'white' if (i + k) % 3 == 0 else 'rubber', 14, cap=False)
kit.RAYS = 22
LOW = {'rockA': .3, 'rockB': .3, 'rockC': .3, 'tent': .35, 'arch': None}
if __name__ == '__main__':
    J = {n: joined(n) for n in GROUPS}
    if '--fast' not in sys.argv:
        for n, me in J.items(): export(n, me, {'arch': 1.2, 'tent': 1.6, 'bones': 1.6, 'can': .3}.get(n, .9), 30); LOW.get(n) and export(n + 'Lo', simpler(me, LOW[n]), .9, 40)
        cols = {m.name: ['#' + ''.join('%02x' % round(255 * (v * 12.92 if v < .0031 else 1.055 * v ** (1 / 2.4) - .055)) for v in next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value[:3]), round(next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Metallic'].default_value, 2), round(next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Roughness'].default_value, 2)] for m in bpy.data.materials if m.name in MATS}
        write('props-model.js', 'PROPS_MODEL', 'build_props.py', 'PROPS_MODEL.look = ' + json.dumps(cols) + ';\n')
    for l in GROUPS.values():
        for o in l: o.hide_render = True; o.hide_viewport = True
    x = {'cactus': (-15, 0), 'palm': (-11, 0), 'pine': (-6.5, 0), 'fir': (-2, 0), 'dead': (2.5, 0), 'bones': (9, -4), 'cactusLo': (-15, -9), 'palmLo': (-11, -9), 'pineLo': (-6.5, -9), 'firLo': (-2, -9), 'rockA': (-13, 6), 'rockB': (-10, 6), 'rockC': (-7, 6), 'basalt': (-3.5, 6), 'grass': (-1.5, 7), 'fern': (0, 7), 'tent': (4, 6), 'fanA': (8, 7), 'fanB': (9, 7), 'fanC': (10, 7), 'can': (11.2, 7.5), 'flag': (12.3, 7), 'board': (14.5, 6), 'tyres': (15, 9), 'arch': (0, -18), 'pebble': (1.2, 8)}
    for n, (a, b) in x.items(): o = bpy.data.objects.new(n + '_view', J[n]); J[n].shade_smooth(); J[n].set_sharp_from_angle(angle=math.radians(30)); bpy.context.scene.collection.objects.link(o); o.location = B((a, .75 if n == 'can' else 0, b))
    cam = stage(0); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'props.blend'), compress=True)
    if '--render' in sys.argv: cam.data.lens = 40; shoot(cam, sys.argv[sys.argv.index('--render') + 1] + '.png', (0, 7, 30), (0, 3, 0), (1600, 800), 20)
